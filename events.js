// Events: traffic runs, drag, street races against a rival, a mountain time
// trial, top-speed trap, drift zone, checkpoint rush, endurance and
// car-specific challenges, each with four difficulty tiers. Targets for timed
// and speed events come from simulating the car's STOCK spec with the real
// physics, so performance parts genuinely make medals easier.
//
// An event wraps a normal Drive: main.js creates the Drive with the event's
// route and traffic, then calls run.tick(drive, dt) every physics frame.
import {Drive,frame} from './drive.js?v=10'
import {specs,setup,motion,shift} from './power.js?v=10'

export const DIFFICULTY=[
 {id:'rookie',name:'Rookie',mult:1,scale:1,rival:.84,gate:null},
 {id:'pro',name:'Pro',mult:1.4,scale:1.12,rival:.93,gate:null},
 {id:'expert',name:'Expert',mult:1.9,scale:1.26,rival:1.02,gate:'proEvents'},
 {id:'legend',name:'Legend',mult:2.6,scale:1.42,rival:1.12,gate:'proEvents'}
]
export const MEDALS=['—','Bronze','Silver','Gold']
const fmtT=t=>t==null?'—':(t>=60?Math.floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0'):t.toFixed(2)+' s')

// ---------- Physics reference runs (stock car, no traffic, straight road) ----------
const cache=new Map()
function sim(spec,{dist=402.3,limit=60}={}){
 const k=spec.key+dist;if(cache.has(k))return cache.get(k)
 const d={id:specs.findIndex(s=>s.key===spec.key),settings:{automatic:true,assist:{tc:true}},time:0,meters:0,damage:0,offroad:false,showroom:false,emit(){}}
 d.shift=dir=>shift(d,dir);setup(d);d.spec=spec;d.tops=[0,...spec.ratio.map(r=>spec.limit*Math.PI*spec.wheel/(30*spec.final*r))];d.rpm=spec.idle
 const dt=1/120;let m=0,t=0,top=0
 // Launch control style start: brake + throttle, then release.
 for(let i=0;i<60;i++)motion(d,dt,{KeyW:true,KeyS:true},0)
 while(m<dist&&t<limit){motion(d,dt,{KeyW:true},0);m+=d.speed*dt;t+=dt;top=Math.max(top,d.speed)}
 const out={time:t,top};cache.set(k,out);return out
}

// ---------- Event catalogue ----------
// target(spec,diff) → [bronze,silver,gold]; better = 'low' (times) or 'high'.
export const EVENTS=[
 {id:'rush',type:'traffic',name:'Rush Hour',route:1,density:2,time:90,better:'high',unit:'pts',base:150,
  blurb:'Score as many traffic points as you can in 90 seconds. Unbanked combos are banked at the flag.',
  target:(s,d)=>[2200,3800,6200].map(x=>Math.round(x*d.scale/50)*50)},
 {id:'alpine-attack',type:'traffic',name:'Alpine Traffic Attack',route:0,density:1,time:180,better:'high',unit:'pts',base:260,
  blurb:'Three minutes on the Alpine Pass. Chain passes and bank big combos.',
  target:(s,d)=>[4200,7800,13500].map(x=>Math.round(x*d.scale/50)*50)},
 {id:'quarter',type:'drag',name:'Quarter Mile',route:1,dist:402.3,better:'low',unit:'s',base:90,
  blurb:'Standing 402 m on a closed road. Launch on GO: hold brake + throttle for launch control.',
  target:(s,d)=>{const t=sim(s).time;return [1.08,1.03,.985].map(f=>+(t*f/Math.pow(d.scale,.25)).toFixed(2))}},
 {id:'half-mile',type:'drag',name:'Half-Mile Roll',route:1,dist:804.7,better:'low',unit:'s',base:120,gate:null,
  blurb:'Standing half mile. Gearing and top-end power decide this one.',
  target:(s,d)=>{const t=sim(s,{dist:804.7}).time;return [1.07,1.03,.99].map(f=>+(t*f/Math.pow(d.scale,.22)).toFixed(2))}},
 {id:'summit',type:'sprint',name:'Summit Time Trial',route:0,density:0,dist:3000,better:'low',unit:'s',base:160,
  blurb:'3 km of the Alpine Pass against the clock, light traffic.',
  target:(s,d)=>{const v=Math.min(s.top,330)/3.6;return [.4,.46,.52].map(f=>+(3000/(v*f*Math.pow(d.scale,.3))).toFixed(1))}},
 {id:'race',type:'race',name:'Bay City Street Race',route:1,density:0,dist:4000,better:'low',unit:'s',base:200,
  blurb:'4 km against a rival in the same car. Beat them to the line. Gold = win.',
  target:()=>null},
 {id:'trap',type:'topspeed',name:'Speed Trap',route:1,clear:true,dist:2600,better:'high',unit:'km/h',base:110,
  blurb:'Highest speed through 2.6 km of clear road.',
  target:(s,d)=>{const v=sim(s,{dist:2600,limit:90}).top*3.6;return [.9,.95,.985].map(f=>Math.round(v*f*Math.pow(d.scale,.25)))}},
 {id:'drift-zone',type:'drift',name:'Drift Zone',route:0,density:0,time:90,better:'high',unit:'pts',base:140,
  blurb:'Score drift points for 90 seconds. Handbrake to start, counter-steer to hold the angle.',
  target:(s,d)=>[250,550,1000].map(x=>Math.round(x*d.scale))},
 {id:'checkpoint',type:'checkpoint',name:'Checkpoint Rush',route:1,density:1,gap:800,start:32,bonus:15,better:'high',unit:'gates',base:180,
  blurb:'Reach a gate every 800 m before the clock runs out. Each gate adds time.',
  target:(s,d)=>[3,6,9].map(x=>Math.round(x*Math.pow(d.scale,.8)))},
 {id:'endurance',type:'endurance',name:'Endurance',route:0,density:2,time:300,better:'high',unit:'km',base:420,gate:'proEvents',
  blurb:'Five minutes in heavy traffic. Distance counts; totalling the car ends the run.',
  target:(s,d)=>[5,7.5,10].map(x=>+(x*Math.pow(d.scale,.5)).toFixed(1))},
 // Vehicle challenges: one car only.
 {id:'v-mustang',type:'drag',car:'gt',name:'Muscle Mile — Mustang GT',route:1,dist:1609.3,better:'low',unit:'s',base:180,
  blurb:'A standing mile in the Mustang. Built for straight lines.',
  target:(s,d)=>{const t=sim(s,{dist:1609.3,limit:90}).time;return [1.06,1.025,.99].map(f=>+(t*f/Math.pow(d.scale,.2)).toFixed(2))}},
 {id:'v-rcf',type:'sprint',car:'rcf',name:'Track Edition — RC F',route:0,density:0,dist:3000,better:'low',unit:'s',base:200,
  blurb:'Summit sprint in the RC F Track Edition.',
  target:(s,d)=>{const v=s.top/3.6;return [.42,.48,.54].map(f=>+(3000/(v*f*Math.pow(d.scale,.3))).toFixed(1))}},
 {id:'v-m5',type:'traffic',car:'m5',name:'Executive Express — M5',route:1,density:2,time:120,better:'high',unit:'pts',base:220,
  blurb:'Two minutes of rush-hour traffic in the M5.',
  target:(s,d)=>[2800,5000,8500].map(x=>Math.round(x*d.scale/50)*50)},
 {id:'v-gtr',type:'drag',car:'gtr',name:'Launch Control — GT-R',route:1,dist:402.3,better:'low',unit:'s',base:130,
  blurb:'Quarter mile in the GT-R. The launch is everything.',
  target:(s,d)=>{const t=sim(s).time;return [1.06,1.02,.98].map(f=>+(t*f/Math.pow(d.scale,.25)).toFixed(2))}},
 {id:'v-svj',type:'topspeed',car:'svj',name:'V12 Velocity — SVJ',route:1,clear:true,dist:3200,better:'high',unit:'km/h',base:150,
  blurb:'Wind the V12 out through the trap.',
  target:(s,d)=>{const v=sim(s,{dist:3200,limit:90}).top*3.6;return [.92,.96,.99].map(f=>Math.round(v*f*Math.pow(d.scale,.25)))}},
 {id:'v-jesko',type:'topspeed',car:'jesko',name:'Absolute — Jesko',route:1,clear:true,dist:4000,better:'high',unit:'km/h',base:180,
  blurb:'Everything the Jesko has on a 4 km run.',
  target:(s,d)=>{const v=sim(s,{dist:4000,limit:100}).top*3.6;return [.92,.96,.99].map(f=>Math.round(v*f*Math.pow(d.scale,.25)))}},
 {id:'v-zr1x',type:'race',car:'zr1x',name:'Hypercar Hunt — ZR1X',route:1,density:0,dist:5000,better:'low',unit:'s',base:240,
  blurb:'5 km race against a rival ZR1X.',target:()=>null},
 {id:'v-r8',type:'drift',car:'r8',name:'Quattro Sideways — R8',route:0,density:0,time:75,better:'high',unit:'pts',base:170,
  blurb:'Drift the all-wheel-drive R8. Harder than it looks.',
  target:(s,d)=>[200,450,800].map(x=>Math.round(x*d.scale))},
 {id:'v-rs',type:'checkpoint',car:'rs',name:'Weissach Rush — GT3 RS',route:0,density:1,gap:700,start:30,bonus:14,better:'high',unit:'gates',base:200,
  blurb:'Checkpoint rush on the Alpine Pass in the GT3 RS.',
  target:(s,d)=>[3,6,9].map(x=>Math.round(x*Math.pow(d.scale,.8)))}
]
export const EVENT_BY=Object.fromEntries(EVENTS.map(e=>[e.id,e]))
export function eventFits(e,key){return !e.car||e.car===key}
export function format(e,v){return v==null?'—':e.unit==='s'?fmtT(v):e.unit==='pts'?Math.round(v).toLocaleString('en-US'):e.unit==='km/h'?Math.round(v)+' km/h':e.unit==='km'?(+v).toFixed(2)+' km':v+' '+e.unit}
export function targets(e,spec,diff){return e.target(spec,DIFFICULTY[diff])}
export function medalFor(e,value,t){
 if(value==null||!t)return 0
 let m=0;for(let i=0;i<3;i++)if(e.better==='low'?value<=t[i]:value>=t[i])m=i+1
 return m
}
// RT for a result: base × difficulty × medal; first clear of a medal tier pays 3×.
export function reward(e,diff,medal,firstGold){
 if(!medal)return {rt:Math.round(e.base*.15),xp:Math.round(e.base*1)}
 const f=[0,.5,.75,1][medal],rt=Math.round(e.base*DIFFICULTY[diff].mult*f*(firstGold?3:1))
 return {rt,xp:Math.round(rt*3)}
}

// ---------- Running an event ----------
export class EventRun{
 constructor(e,diff,spec){
  this.e=e;this.diff=diff;this.spec=spec;this.stock=specs.find(s=>s.key===spec.key)
  this.t=e.type==='race'?null:targets(e,this.stock,diff)
  this.phase='countdown';this.count=e.type==='drag'||e.type==='race'||e.type==='topspeed'?3.4:1.6
  this.time=0;this.value=null;this.done=false;this.result=null;this.gates=0;this.next=0;this.left=e.start||e.time||0;this.peak=0
  this.drift0=0
 }
 // Called after the Drive is created, before the first frame.
 attach(d){
  this.d=d;this.s0=d.s;this.m0=d.meters
  if(this.e.clear||this.e.type==='drag'||this.e.type==='race')d.traffic.length=0
  if(this.e.type==='checkpoint')this.next=this.e.gap
  if(this.e.type==='race')this.makeRival(d)
 }
 makeRival(d){
  const id=specs.findIndex(s=>s.key===this.spec.key),k=DIFFICULTY[this.diff].rival
  const r=this.rival=new Drive(d.route,{...d.settings,car:id,density:1},()=>{})
  r.traffic.length=0
  const p=structuredClone(this.stock);p.nm*=k;p.hp*=k;p.exhaustGain=1;p.exhaustTone=0;r.spec=p
  r.tops=[0,...p.ratio.map(x=>p.limit*Math.PI*p.wheel/(30*p.final*x))]
  r.offset=-3.8;this.rivalM=0
 }
 stepRival(dt,go){
  const r=this.rival;if(!r)return
  const v=r.speed,smax=Math.min(8.2,v*.445*r.spec.steering)*(1-.36*Math.max(0,Math.min(1,(v-31)/60)))||1
  const bend=frame(r.s).bend,need=bend*v*v*.059/smax
  let ff=need/.67;ff=need/(.67+.33*Math.min(1,Math.abs(ff)))
  // Lift for tight bends like a sensible driver.
  const ahead=Math.abs(frame(r.s+v*1.6).bend),vcap=Math.sqrt(r.spec.corner*1.05/Math.max(1e-5,ahead*.059*2))
  const keys=go?{KeyW:v<vcap,KeyS:v>vcap*1.12,Axis:Math.max(-1,Math.min(1,ff+.32*(-3.8-r.offset)-.2*r.lateral))}:{KeyW:true,KeyS:true}
  r.step(dt,keys);this.rivalM=r.meters
 }
 // Returns true while running. dt = physics time step.
 tick(d,dt,keys){
  if(this.done)return false
  if(this.phase==='countdown'){
   this.count-=dt
   // Hold the car on the line (drag / race / trap) during the countdown.
   if(this.e.type==='drag'||this.e.type==='race'||this.e.type==='topspeed'){
    if(d.speed>.5&&this.count>.05){this.jump=true}
    d.speed=0;d.s=this.s0;this.m0=d.meters
   }
   if(this.e.type==='race')this.stepRival(dt,false)
   if(this.count<=0){this.phase='run';this.time=0;this.s0=d.s;this.m0=d.meters;this.drift0=(d.tally.driftPoints||0);if(this.rival){this.rival.meters=0;this.rivalM=0}}
   return true
  }
  this.time+=dt
  const e=this.e,m=d.meters-this.m0
  if(e.type==='race')this.stepRival(dt,true)
  this.peak=Math.max(this.peak,d.speed)
  if(d.total){return this.finish(e.type==='endurance'?+(m/1000).toFixed(2):null,'TOTALLED')}
  switch(e.type){
   case 'traffic':this.left=e.time-this.time;if(this.left<=0){if(d.pool>0)d.bank('flag');return this.finish(Math.floor(d.score))}break
   case 'drag':if(m>=e.dist)return this.finish(+(this.time+(this.jump?.5:0)).toFixed(3));break
   case 'sprint':if(m>=e.dist)return this.finish(+this.time.toFixed(2));break
   case 'topspeed':if(m>=e.dist)return this.finish(Math.round(this.peak*3.6));break
   case 'drift':this.left=e.time-this.time;if(this.left<=0)return this.finish(Math.round(this.driftPoints(d)));break
   case 'endurance':this.left=e.time-this.time;if(this.left<=0)return this.finish(+(m/1000).toFixed(2));break
   case 'checkpoint':{
    this.left-=dt
    if(m>=this.next){this.gates++;this.next+=e.gap;this.left+=e.bonus/Math.pow(DIFFICULTY[this.diff].scale,.4);this.gateAt=this.time}
    if(this.left<=0)return this.finish(this.gates);break}
   case 'race':
    if(m>=e.dist||this.rivalM>=e.dist){
     const win=m>=e.dist&&m>=this.rivalM
     if(!this.rivalT&&this.rivalM>=e.dist)this.rivalT=this.time
     if(m>=e.dist){const gap=win?0:this.time-(this.rivalT||this.time);this.win=win;return this.finish(+this.time.toFixed(2),null,win?3:gap<2?2:gap<6?1:0)}
     // The rival finished first: keep racing for a lower medal (up to 6 s behind).
     if(this.time-this.rivalT>6)return this.finish(null,'RIVAL WINS',0)
    }
    break
  }
  return true
 }
 driftPoints(d){return (d.tally.driftPoints||0)-this.drift0+d.driftChain}
 finish(value,why,forced){
  this.done=true;this.value=value;this.why=why||null
  this.medal=forced??medalFor(this.e,value,this.t)
  this.result={id:this.e.id,diff:this.diff,value,medal:this.medal,why:this.why,win:!!this.win}
  return false
 }
 // HUD lines for the event panel.
 hud(d){
  const e=this.e,m=d.meters-this.m0
  if(this.phase==='countdown'){const n=Math.ceil(this.count-.4);return {big:n>0?String(n):'GO',main:e.name,sub:this.jump?'JUMP START  +0.5 s':DIFFICULTY[this.diff].name.toUpperCase()}}
  const T=this.t,goal=T?'GOLD '+format(e,T[2]):''
  switch(e.type){
   case 'traffic':return {main:Math.max(0,this.left).toFixed(1)+' s',sub:goal,bar:1-this.time/e.time}
   case 'drag':case 'sprint':return {main:fmtT(this.time),sub:Math.round(Math.max(0,e.dist-m))+' m TO GO   ·   '+goal,bar:m/e.dist}
   case 'topspeed':return {main:Math.round(this.peak*3.6)+' km/h',sub:Math.round(Math.max(0,e.dist-m))+' m   ·   '+goal,bar:m/e.dist}
   case 'drift':return {main:Math.round(this.driftPoints(d)).toLocaleString('en-US')+' pts',sub:Math.max(0,this.left).toFixed(1)+' s   ·   '+goal,bar:1-this.time/e.time}
   case 'endurance':return {main:(m/1000).toFixed(2)+' km',sub:Math.max(0,this.left).toFixed(0)+' s left   ·   '+goal,bar:1-this.time/e.time}
   case 'checkpoint':return {main:Math.max(0,this.left).toFixed(1)+' s',sub:'GATES '+this.gates+'   ·   NEXT '+Math.round(this.next-m)+' m   ·   '+goal,bar:Math.min(1,this.left/40)}
   case 'race':{const gap=m-this.rivalM;return {main:fmtT(this.time),sub:(gap>=0?'LEADING  +':'BEHIND  ')+Math.round(Math.abs(gap))+' m   ·   '+Math.round(Math.max(0,e.dist-m))+' m TO GO',bar:m/e.dist,rival:this.rivalM/e.dist}}
  }
  return {main:''}
 }
}
