import {fleet} from './fleet-spec.js?v=7'
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,approach=(a,b,r,dt)=>mix(a,b,1-Math.exp(-r*dt))
export const HALF=2304, isCity=s=>(Math.floor(s/HALF)&1)!==0, start=s=>s*HALF+128
export const covered=s=>{const r=s%4608;return r>=704&&r<832||r>=3008&&r<3136}
const tau=2*Math.PI
function blend(s){let t=clamp((s%4608-2120)/355)*(1-clamp((s%4608-4424)/184));return t*t*(3-2*t)}
export function X(s){return (43*Math.sin(s*.007)+14*Math.sin(s*.015+1.4)+4.6*Math.sin(s*.027+2))*(1-.68*blend(s))}
export function Y(s){return (6.5*Math.sin(s*.011+.45)+2.4*Math.sin(s*.02))*(1-.92*blend(s))}
export function frame(s){
 const dx=(X(s+.2)-X(s-.2))*2.5,dy=(Y(s+.2)-Y(s-.2))*2.5,cos=1/Math.hypot(1,dx)
 return {x:X(s),y:Y(s),z:-s,cos,sin:dx*cos,yaw:-Math.atan(dx),slope:Math.atan(dy*cos),bend:(X(s+2)+X(s-2)-2*X(s))*.25*cos*cos*cos}
}
export const point=(p,l,h=0)=>[p.x+l*p.cos,p.y+h,p.z+l*p.sin]
import {setup,motion,shift} from './power.js?v=9'
import {place,populate,tickCity,roam,pose} from './island.js?v=7'
const {sin,cos,abs,max,min,sign}=Math
// Traffic scoring (Phase 2). Base points by speed plus a close / precision
// bonus bank straight into the protected score. The combo multiplier's extra
// points and the streak milestones collect in an unbanked combo pool that
// banks when the combo window lapses; a collision wipes only that pool.
// Each car scores once, and stopped traffic never scores.
export const TIERS=[[0,1],[5,1.5],[10,2],[15,3],[25,4],[35,5],[50,8],[75,10]]
export const mult=n=>{let m=1;for(const t of TIERS)if(n>=t[0])m=t[1];return m}
export const nextTier=n=>TIERS.find(t=>t[0]>n)||null
export const MILESTONES={5:250,10:500,25:1500,50:4000,100:10000}
export const PASS={standard:25,high:75,veryHigh:150,close:100,precision:200,highAt:36,veryHighAt:55,closeGap:.92,precisionGap:.3,minTraffic:2.5}
export const WINDOW=8
export class Drive{
 constructor(route,settings,emit){
 this.settings=settings;this.emit=emit;this.route=route;this.roam=route===2;this.id=settings.car||0
 this.origin=this.s=start(route===1?1:0);this.time=0;this.meters=0;this.passes=0;this.best=0;this.streak=0;this.risk=0
 this.score=this.peak=this.survival=this.damage=this.next=this.offset=this.cam=this.elapsed=this.signal=this.scrape=0
 this.credits=0;this.pool=0;this.comboBase=0;this.banked=0;this.bestBank=0;this.combo=0;this.dropped=0;this.tally={};this.driftBest=0;this.zone=route?'BAY CITY':'ALPINE PASS';this.city=!!route;this.map=false;this.lights=false;this.traffic=[]
 setup(this);if(this.roam)place(this)
 this.buildTraffic()
 }
 buildTraffic(){
 if(this.roam)return populate(this)
 this.traffic.length=0
 const density=[1.65,1,.70][this.settings.density]
 let d=0
 const order=fleet.map((_,i)=>i)
 for(let k=0;k<54;k++){
 if(k%order.length===0)for(let i=order.length-1;i>0;i--){
 const n=Math.floor(Math.random()*(i+1));[order[i],order[n]]=[order[n],order[i]]
 }
 const type=order[k%order.length],spec=fleet[type]

 let lane=[0,2,1,0,2,1,0,1,2][k%9]
 // Show adjacent drivers at launch without spawning traffic against a moving car.
 if(k<2&&this.time===0)d=k===0?3.5:5.75
 else d=k?d+(16+Math.random()*20)*density:25
 let v=[16,21,12][lane]+Math.random()*5-(spec[4]>1.8?1.5:0)
 this.traffic.push({uid:this.next++,dir:1,s:this.s+d,lane,x:(lane-1)*3.8,v,target:v,type,passed:false,halfWidth:.945+spec[2]*.5,halfLength:2.29+spec[3]*.5,spin:0,vx:0,signal:0,brake:0,check:this.time+3+Math.random()*10})
 }
 }
 shift(dir){shift(this,dir)}
 reset(){
 if(this.total)return
 setup(this);this.drop('reset');this.cool=.45;this.offset=0
 if(this.roam)place(this)
 if(this.roam){
  while(this.traffic.some(c=>Math.hypot(c.x-this.x,c.n-this.n)<9)&&this.n< -355)this.n+=12
 }else{
  while(this.traffic.some(c=>Math.abs(c.s-this.s)<9&&Math.abs(c.x)<2.2))this.s+=12
 }
 for(const c of this.traffic)c.seen=false
 this.impact=null;this.emit("notice","CAR RESET")
 }
 get stats(){return [Math.floor(this.score),this.peak,this.passes,this.best,mult(this.best),this.meters,this.survival]}
 award(c,gap){
 if(c.passed||this.total||this.cool>.05||this.reverse||this.speed<3)return
 c.passed=true
 // Anti-farm: parked, crashed or light-stopped traffic is not an overtake.
 if(abs(c.v)<PASS.minTraffic)return
 const speed=this.speed,P=PASS
 let base=P.standard,kind='overtake',tag='OVERTAKE'
 if(speed>P.veryHighAt){base=P.veryHigh;kind='veryHigh';tag='VERY HIGH-SPEED PASS'}
 else if(speed>P.highAt){base=P.high;kind='highSpeed';tag='HIGH-SPEED PASS'}
 let bonus=0,style=''
 if(gap<P.precisionGap&&speed>16){bonus=P.precision;style='exceptional';tag='PRECISION PASS'}
 else if(gap<P.closeGap&&speed>12){bonus=P.close;style='nearMiss';tag='CLOSE PASS'}
 this.passes++;this.streak++;this.risk=WINDOW
 this.best=max(this.best,this.streak)
 const m=mult(this.streak),up=m>mult(this.streak-1),milestone=MILESTONES[this.streak]||0
 const raw=base+bonus,points=Math.round(raw*m)
 this.score+=raw;this.comboBase+=raw
 this.pool+=points-raw+milestone;this.combo++
 this.tally[kind]=(this.tally[kind]||0)+1;if(style)this.tally[style]=(this.tally[style]||0)+1
 this.emit('earned',[points,tag,m,up,0,style||kind,{base,bonus,milestone,gap,speed,kind,style,streak:this.streak,pool:this.pool}])
 if(milestone)this.emit('milestone',[this.streak,milestone])
 }
 // Bank the live combo pool into the protected score.
 bank(reason='window'){
 if(this.pool>0){
  const p=Math.round(this.pool);this.score+=p;this.banked+=p;this.bestBank=max(this.bestBank,p+this.comboBase)
  this.emit('bank',[p,this.streak,reason,this.comboBase])
 }else if(this.comboBase)this.emit('bank',[0,this.streak,reason,this.comboBase])
 this.pool=0;this.streak=0;this.risk=0;this.combo=0;this.comboBase=0
 }
 // A collision ends the combo and wipes everything that was not banked yet.
 drop(reason='crash'){
 if(this.pool>0||this.comboBase){const p=Math.round(this.pool);this.dropped+=p;this.emit('dropped',[p,this.streak,reason,this.comboBase])}
 this.pool=0;this.streak=0;this.risk=0;this.combo=0;this.comboBase=0
 }
 hit(normal,side,frontal,closing,c,front=1){
 if(this.total||this.cool||normal<.85&&closing<2)return
 const glance=frontal<.44
 // A wall scrape halves the drift chain; a real impact wipes it.
 this.driftChain=glance&&normal<8?this.driftChain*.5:0
 let force=normal+(glance?min(6,abs(closing)*.09):0)
 const severe=!glance&&normal>24&&frontal>.56||normal>36
 this.damage=severe?100:min(99,this.damage+max(1,force*(glance?.55:1.62)))
 this.hurt=clamp(force*.045,.16,1);this.cool=.52;this.drop(severe?'total':glance?'scrape':'contact');this.jolt=side*clamp(force*.23,.62,5)
 this.scrape=sign(-side)||1;this.impact={side:this.scrape,front,force,glance,speed:this.speed,at:this.time,car:c}
 if(c)c.passed=true
 if(severe){
  this.total=true;this.cam=0;this.map=false;this.elapsed=0;this.emit("total",force)
 }else{
  // Banked score is protected; the combo pool was already dropped above.
  this.emit('crash',this.hurt)
  this.emit('notice',glance?'SCRAPE':'CONTACT')
 }
 }
 contact(c,x,z,a){
 // Separating axes of both chassis. Use the normal component of relative velocity.
 const f=fleet[c.type],p=this.spec,W=p.width*.49,L=p.length*.493,w=f[2]*.493,l=f[3]*.49
 const X=sin(a),Z=cos(a),v=this.speed*(this.reverse?-1:1)
 let near=99,nx=0,nz=0
 for(const [u,b] of [[1,0],[0,1],[Z,-X],[X,Z]]){
  let proj=u*x+b*z,depth=W*abs(u)+L*abs(b)+w*abs(Z*u-X*b)+l*abs(X*u+Z*b)-abs(proj)
  if(depth<near){near=depth;nx=u*(sign(proj)||1);nz=b*(sign(proj)||1)}
 }
 if(near>0){
  const rv=v-c.v*Z,closing=max(0,rv*nz+(this.lateral-c.v*X-c.vx)*nx)
  const coverage=clamp((W+w-abs(x))/(W+w))
  const frontal=abs(nz)*(.35+.65*clamp(coverage*2.1))
  this.hit(closing*(.45+.55*max(frontal,abs(nx))),-nx||-sign(x)*.32,frontal,rv,c,sign(z)||1)
  if(this.total)return
  c.passed=true;c.touched=true
  if(this.roam){
   const sn=sin(this.heading),cs=cos(this.heading)
   this.x-=(near+.002)*(nx*cs+nz*sn);this.n-=(near+.002)*(nz*cs-nx*sn)
   if(c.v*(nx*X+nz*Z)<0){c.v=0;c.aim=0}
  }else{
   this.offset=clamp(this.offset-nx*(near+.002),-5.56,5.56);this.s-=nz*(near+.002)*frame(this.s).cos
   if(nz<0)c.v=min(this.speed,c.v)
  }
  if(nz*sign(v)>0)this.speed=max(0,this.speed-abs(nz)*closing*(frontal>.5?1:.37))
  return
 }
 const speedDiff=v-c.v*Z
 if(!c.heard&&Math.abs(speedDiff)>4&&Math.abs(x)<7.6&&z*speedDiff>0&&abs(z)<min(12,.16*abs(speedDiff))){
  c.heard=true;this.emit('pass',[sign(x),abs(x),abs(speedDiff)])
 }
 if(abs(z)>18)c.heard=false
 if(z>3&&z<14&&abs(x)<8&&!c.passed&&Z>.79)c.seen=true
 if(abs(z)<2.8&&c.seen&&Z>.79)c.gap=min(c.gap??10,abs(x)-W-w)
 if(z<-(L+l)&&c.seen&&!c.passed&&Z>.79&&c.gap<6.7&&v>c.v+.8){
  this.award(c,max(0,c.gap))
 }
 if(z< -11||z>14){c.seen=false;c.gap=undefined}
 }
 step(dt,key){
 if(!(dt>0))return
 if(this.total){
  this.elapsed+=dt
  const slow=dt*.081*Math.exp(-this.elapsed*1.5)
  for(const ai of this.traffic)if(this.impact.car!==ai&&!this.roam){ai.s+=ai.v*slow;ai.spin+=ai.v*slow/.35}
  this.flash=0;this.boost=0;this.throttle=0;this.rpm=approach(this.rpm,870,4.3,dt)
  this.hurt=max(0,this.hurt-dt*.7);return}
 this.time+=dt
 const p=this.roam?pose(this.x,this.n,this.heading):frame(this.s),v=motion(this,dt,key,p.slope)
 this.tunnel=!this.roam&&covered(this.s)
 this.peak=max(this.peak,this.speed)
 if(this.risk>0){this.risk=max(0,this.risk-dt);if(!this.risk)this.bank('window')}
 if(v>2){this.survival+=dt;this.score+=dt*(.35+v*.017+v*v*.00035)}
 // Drift scoring: angle x speed while sliding; the chain banks after 0.9 s of grip.
 const ang=abs(this.driftAngle)
 if(ang>.16&&this.speed>8){this.driftChain+=dt*ang*57.3*this.speed*.0875;this.driftHold=.9}
 else if(this.driftChain>0&&(this.driftHold-=dt)<=0){
  const pts=Math.round(this.driftChain);this.driftChain=0
  if(pts>=15){const credit=0;this.score+=pts;this.driftBest=max(this.driftBest,pts);this.tally.drifts=(this.tally.drifts||0)+1;this.tally.driftPoints=(this.tally.driftPoints||0)+pts
   this.emit('earned',[pts,'DRIFT',1,false,credit,'drift'])}
 }
 if(this.roam){
  roam(this,dt,v);tickCity(this,dt,!this.aiAt||this.time>=this.aiAt)
  if(!this.aiAt||this.time>=this.aiAt)this.aiAt=this.time+.054
  return
 }
 const want=clamp(this.steer*(.67+.33*abs(this.steer))*min(8.2,v*.445*this.spec.steering)*(1-.36*clamp((v-31)/60))-p.bend*v*v*.059,-8,8)
 const limit=this.spec.corner*1.14*(1-.27*this.slip)
 const diff=clamp((want-this.lateral)*(this.steer?7.1:9),-limit,limit)
 this.lateral+=(diff+this.jolt*7)*dt
 this.roll=approach(this.roll,-diff*.00275*this.spec.rollScale,8,dt)
 this.offset+=this.lateral*dt
 if(abs(this.offset)>5.53){
  let side=sign(this.offset);this.offset=side*5.52
  if(v>2&&abs(this.lateral)>1.2)this.hit(abs(this.lateral),-side,0,v,null)
  this.lateral=-side*.38;this.speed*=Math.exp(-.52*dt)
 }
 this.skid=clamp((abs(this.lateral)*v/330+abs(p.bend)*v*v*.041-.83)*1.65)+(+this.braking)*clamp(v*.02)*.3
 this.s+=v*dt*p.cos
 if(isCity(this.s)!==this.city){this.city=!this.city;this.zone=this.city?'BAY CITY':'ALPINE PASS';this.emit('zone')}
 const updateAI=!this.lastThink||this.time-this.lastThink>=.048
 if(updateAI)this.lastThink=this.time
 for(const c of this.traffic){
 const rate=c.rate=(!c.rate||this.time>c.update)?frame(c.s).cos:c.rate
 if(!c.update||this.time>c.update)c.update=this.time+.1
 // A driver signals, rechecks the gap, then moves over smoothly.
 const gap=c.s-this.s
 const clearLane=to=>{
  if(to<0||to>2)return false
  const x=(to-1)*3.8
  if(gap>-19&&gap<Math.max(26,(this.speed-c.v)*3.5+14)&&Math.abs(this.offset-x)<3.45)return false
  return !this.traffic.some(b=>b!==c&&(b.lane===to||b.lane+b.signal===to||Math.abs(b.x-x)<3.5)&&Math.abs(b.s-c.s)<22+Math.max(0,Math.sign(b.s-c.s)*(c.v-b.v))*3)
 }
 if(this.time>=c.check&&!c.signal){
  c.check=this.time+9+Math.random()*12
  if(gap>44&&gap<270){
   const to=c.lane===1?(Math.random()<.5?0:2):1
   if(clearLane(to)){c.signal=to-c.lane;c.begin=this.time+1.25}
  }
 }
 c.vx=0
 if(c.signal&&this.time>=c.begin){
  if(this.time-c.begin<dt&&!clearLane(c.lane+c.signal))c.signal=0
  const u=clamp((this.time-c.begin)/2.95)
  c.x=(c.lane-1+c.signal*u*u*(3-2*u))*3.8
  c.vx=c.signal*3.8*6*u*(1-u)/2.95
  if(u>=1){c.lane+=c.signal;c.signal=0}
 }
 if(updateAI||c.aim==null){
 let aim=c.target
 if(gap<0&&gap>-65&&Math.abs(this.offset-c.x)<2.2)aim=Math.min(aim,Math.max(0,this.speed+(-gap-7-c.v*1.1)*.58))
 for(const b of this.traffic)if(b!==c&&Math.abs(c.x-b.x)<2.4&&b.s>c.s&&b.s-c.s<41)aim=Math.min(aim,Math.max(0,Math.min((b.s-c.s-6)*.9,b.v+(b.s-c.s-7-1.2*c.v)*.62)))
 c.aim=aim
 }
 const aim=c.aim
 c.brake=aim<c.v-.62?.48:Math.max(0,c.brake-dt)
 c.v+=clamp(aim-c.v,-7*dt,2.4*dt)
 c.spin=(c.spin+dt*c.v/fleet[c.type][6])%tau
 c.s+=dt*c.v*rate
 const delta=c.s-this.s
 if(delta< -430||delta>2380){
  let ahead=this.s+470+Math.random()*400
  while(this.traffic.some(b=>b!==c&&abs(c.x-b.x)<3.6&&abs(b.s-ahead)<37))ahead+=38
  c.s=ahead;c.uid=this.next++;c.passed=c.seen=c.touched=c.heard=false;c.gap=undefined
  c.v=c.target;c.signal=0;c.x=(c.lane-1)*3.8;continue
 }
 if(abs(delta)<15)this.contact(c,c.x-this.offset,delta/p.cos,0)
 if(this.total)break
 }
 }
}
