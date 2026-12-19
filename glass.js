// Redline Nine — rain on the windscreen and the wipers, for the cockpit view.
// Drawn on the cockpit canvas before the dashboard, pillars and roof lining, so the cabin covers the
// edges of the glass exactly as it does the road. Drops land at a rate set by the rain (d.rainOnGlass
// from atmos.js; none in tunnels), creep down the glass when slow and are pushed up and outward by the
// airflow at speed. The wipers park below the dash, run intermittently in a drizzle and continuously
// in heavy rain, and clear every drop their blades pass over.
const TAU=Math.PI*2
let sprite=null
function bead(){
 const c=document.createElement('canvas');c.width=c.height=64
 const g=c.getContext('2d')
 // a lens of water: the world behind it darker and inverted, a bright rim of sky on top, a dark meniscus below
 let r=g.createRadialGradient(28,26,2,32,32,30)
 r.addColorStop(0,'rgba(210,222,235,.30)');r.addColorStop(.55,'rgba(40,48,58,.22)');r.addColorStop(.86,'rgba(8,10,14,.42)');r.addColorStop(1,'rgba(8,10,14,0)')
 g.fillStyle=r;g.beginPath();g.arc(32,32,30,0,TAU);g.fill()
 r=g.createRadialGradient(22,19,0,22,19,10)
 r.addColorStop(0,'rgba(255,255,255,.95)');r.addColorStop(1,'rgba(255,255,255,0)')
 g.fillStyle=r;g.beginPath();g.arc(22,19,10,0,TAU);g.fill()
 g.strokeStyle='rgba(235,242,250,.35)';g.lineWidth=2.2;g.beginPath();g.arc(32,32,26,3.6,5.6);g.stroke()
 return c
}
const state={drops:[],last:0,acc:0,phase:0,pause:0,angle:0,prev:0,smear:[]}
// Blades as fractions of the canvas: pivot, length, sweep (radians, counter-clockwise from parked to the right)
const BLADES=[{x:.25,y:.86,len:.5,sweep:2.03},{x:.62,y:.86,len:.45,sweep:1.86}]
export function windscreen(c,w,h,d){
 const t=d.time||0,dt=Math.min(.1,Math.max(0,t-state.last));state.last=t
 const rain=d.rainOnGlass||0,v=d.speed||0,S=state
 if(!sprite)sprite=bead()
 if(rain<.01&&!S.drops.length&&S.angle<.002)return
 // new drops: more in heavy rain and at speed (the screen runs into them)
 S.acc+=rain*(60+v*3)*dt
 while(S.acc>=1&&S.drops.length<320){
  S.acc-=1
  S.drops.push({x:Math.random(),y:Math.random()*.78,r:.003+Math.random()**2*.0105,age:0,life:5+Math.random()*9,vx:0,vy:0})
 }
 if(S.acc>=1)S.acc=0
 // airflow above ~50 km/h drives the water up and away from the centre; below it the water creeps down
 const push=Math.max(0,v-14)*.0045
 for(const p of S.drops){
  p.age+=dt
  if(p.r>.0045||push>0){
   p.vy=push>0?-push*(.6+p.r*120):.004+p.r*1.2
   p.vx=push>0?(p.x-.48)*push*.8:0
   p.y+=p.vy*dt;p.x+=p.vx*dt
  }
 }
 S.drops=S.drops.filter(p=>p.age<p.life&&p.y>-.05&&p.y<.92&&p.x>-.05&&p.x<1.05)
 // wipers: off, intermittent (drizzle), slow, fast; one sweep is out and back
 const period=rain<.05?0:rain<.3?1.7:rain<.7?1.45:1.05,gap=rain<.3?2.6:0
 let a=0
 if(period||S.phase>0){
  if(S.pause>0)S.pause-=dt
  else{
   S.phase+=dt/(period||1.3)
   if(S.phase>=1){S.phase=0;S.pause=gap;if(!period)S.phase=0}
  }
  a=(1-Math.cos(TAU*S.phase))/2
 }
 S.prev=S.angle;S.angle=a
 // clear what the blades crossed this frame
 const lo=Math.min(S.prev,S.angle),hi=Math.max(S.prev,S.angle)
 if(hi-lo>1e-4){
  for(const b of BLADES){
   const px=b.x*w,py=b.y*h,L=b.len*w
   const a0=lo*b.sweep-.02,a1=hi*b.sweep+.02
   S.drops=S.drops.filter(p=>{
    const dx=p.x*w-px,dy=py-p.y*h,ang=Math.atan2(dy,dx),r=Math.hypot(dx,dy)
    return !(r>L*.22&&r<L*1.02&&ang>=a0&&ang<=a1)
   })
   S.smear.push({b,a:a1*.5+a0*.5,life:.35})
  }
 }
 // draw: smeared film, drops, then the blades
 c.save()
 const light=1-.55*(d.cabinDim||0)
 for(const m of S.smear){
  m.life-=dt
  const px=m.b.x*w,py=m.b.y*h,L=m.b.len*w
  c.strokeStyle='rgba(200,215,230,'+(Math.max(0,m.life)*.12*light).toFixed(3)+')';c.lineWidth=L*.05
  c.beginPath();c.arc(px,py,L*.62,-m.a-.05,-m.a+.05);c.stroke()
 }
 S.smear=S.smear.filter(m=>m.life>0)
 c.globalAlpha=.9*light
 for(const p of S.drops){
  const r=p.r*w,f=Math.min(1,p.age*6)
  c.globalAlpha=.9*light*f
  if(p.vy<-.01){c.drawImage(sprite,p.x*w-r,p.y*h-r,r*2,r*2+Math.min(r*3,-p.vy*w*.08))} // streaking upward at speed
  else c.drawImage(sprite,p.x*w-r,p.y*h-r,r*2,r*2.15)
 }
 c.globalAlpha=1
 if(S.angle>.002||period){
  for(const b of BLADES){
   const px=b.x*w,py=b.y*h,L=b.len*w,ang=S.angle*b.sweep,cs=Math.cos(ang),sn=-Math.sin(ang)
   c.lineCap='round'
   c.strokeStyle='#0b0c0e';c.lineWidth=Math.max(3,w*.004)
   c.beginPath();c.moveTo(px,py);c.lineTo(px+cs*L*.62,py+sn*L*.62);c.stroke()
   c.lineWidth=Math.max(4,w*.0055)
   c.beginPath();c.moveTo(px+cs*L*.22,py+sn*L*.22);c.lineTo(px+cs*L,py+sn*L);c.stroke()
   c.strokeStyle='rgba(120,126,134,.55)';c.lineWidth=1.2
   c.beginPath();c.moveTo(px+cs*L*.22-sn*2,py+sn*L*.22+cs*2);c.lineTo(px+cs*L-sn*2,py+sn*L+cs*2);c.stroke()
  }
 }
 c.restore()
}
