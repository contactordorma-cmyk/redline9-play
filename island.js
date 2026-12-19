import {fleet} from './fleet-spec.js?v=7'
import {chase} from './power.js?v=10'
const {abs,min,max,sin,cos,hypot,PI,floor}=Math
export const grid=[-640,-320,0,320,640],edge=655
export const elevation=n=>n<30?0:n>610?57:28.5-28.5*cos((n-30)*PI/580)
export function pose(x,n,h){
 const sn=sin(h),cs=cos(h),slope=Math.atan((elevation(n+cs)-elevation(n-cs))*.5)
 return {x,y:elevation(n),z:-n,cos:cs,sin:sn,yaw:-h,slope,bend:0}
}
let seed=57
function rand(){return ((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296}
export const props=[],blocks=[]
for(let row=0;row<4;row++)for(let col=0;col<4;col++){
 let X=grid[col],N=grid[row]
 for(let i=0;i<6;i++)for(let j=0;j<6;j++){
  let x=X+40+i*48,n=N+40+j*48
  if(n<64&&rand()>.18){
   blocks.push({x,n,w:23+rand()*19,l:24+rand()*17,height:7+rand()**1.9*(abs(x)<330?133:60),style:floor(rand()*4)})
  }else{
   let amount=n<10?3:9
   for(let k=0;k<amount;k++){
    let kind=n<0?'palm':rand()>.76?'rock':'pine'
    let h=kind==='rock'?2+rand()*6:5+rand()*20
    props.push({x:x+rand()*42-21,n:n+rand()*42-21,h,kind,r:kind==='rock'?h*.36:.29})
   }
  }
 }
 for(let i=0;i<14;i++)for(let s of [-1,1]){
  const k=18+i*21.8
  for(const [x,n] of [[X+k,N+160+s*148],[X+160+s*148,N+k]]){
   props.push({x,n,kind:n>0?'pine':i%3?'palm':'lamp',h:n>0?rand()*10+7:rand()*5+8,r:.2})
  }
 }
}
const bins=new Map(),key=(x,n)=>floor(x/40)*100+floor(n/40)
for(const p of [...blocks,...props]){
 const k=key(p.x,p.n);if(!bins.has(k))bins.set(k,[])
 bins.get(k).push(p)
}
export function nearby(x,n,r,cb){
 for(let i=floor((x-r)/40);i<=floor((x+r)/40);i++)for(let j=floor((n-r)/40);j<=floor((n+r)/40);j++){
  const a=bins.get(i*100+j);if(a)for(let p of a)cb(p)
 }
}
export function place(d){
 d.x=1.91;d.n=-565;d.heading=0;d.offroad=false;d.offset=0;d.city=true;d.zone='MARINA'
}
export function roam(d,dt,v){
 const input=d.steer*(.52+.48*abs(d.steer))
 const rate=Math.sign(v)*min(abs(v)*.221*d.spec.steering*(d.spec.gen<2?1:2.72/d.spec.base),d.spec.corner/max(abs(v),1))*input*(1+d.slip*.38)*(d.offroad?.65:1)
 // While sliding, the body rotates further than the path (oversteer).
 const slide=d.driftAngle||0
 d.yawRate=chase(d.yawRate,rate*(1+1.1*abs(slide)),7.5*d.spec.steering,dt)
 d.heading+=dt*d.yawRate+(slide-(d.lastSlide??slide));d.lastSlide=slide
 const tr=d.heading-slide,sn=sin(tr),cs=cos(tr)
 d.lateral=d.jolt;d.skid=min(1,abs(rate*v)*.064*abs(input)+(d.offroad?.3:0)+abs(slide)*1.4*min(1,v/10))
 d.roll=chase(d.roll,-d.yawRate*v*.003*d.spec.rollScale,8,dt)
 let x=d.x+dt*(v*sn+d.lateral*cs),n=d.n+dt*(v*cs-d.lateral*sn)
 let rx=abs(sn)*d.spec.length*.5+abs(cs)*d.spec.width*.5,rn=abs(cs)*d.spec.length*.5+abs(sn)*d.spec.width*.5
 function wall(side,push,dx,dn){
  const nx=side?push:0,nn=side?0:push
  let component=(sn*nx+cs*nn)*Math.sign(v)
  if(component>=0)return
  if(side)x+=push*dx;else n+=push*dn
  d.hit(abs(component*v),nx*cs-nn*sn,-component,0,null,Math.sign(v))
  d.speed*=1-component*component
 }
 if(abs(x)+rx>edge)wall(1,-Math.sign(x),abs(x)+rx-edge,0)
 if(abs(n)+rn>edge)wall(0,-Math.sign(n),0,abs(n)+rn-edge)
 nearby(x,n,28,p=>{
  const dx=rx+(p.r||p.w/2)-abs(p.x-x),dn=rn+(p.r||p.l/2)-abs(p.n-n)
  if(dx>0&&dn>0)wall(dx<dn,dx<dn?Math.sign(x-p.x):Math.sign(n-p.n),dx,dn)
 })
 d.x=x;d.n=n
 d.offroad=min(abs(x-Math.round(x/320)*320),abs(n-Math.round(n/320)*320))>8
 d.city=n<50;d.zone=n>420?'SUMMIT RIDGE':n>50?'PINE VALLEY':n<-480||abs(x)>600?'MARINA':'BAY CITY'
}
// Each route is a series of tangents and circular arcs with continuous heading.
function circuit(x0,x1,y0,y1,dir,lane){
 const points=[[x0,y0],[x0,y1],[x1,y1],[x1,y0]]
 if(dir<0)points.reverse()
 const pieces=[];let len=0
 function seg(s,x,n,h,k,turn=0){pieces.push({a:len,b:len+s,x,n,h,k,turn});len+=s}
 for(let i=0;i<4;i++){
  const [x,n]=points[i],[u,v]=points[(i+1)%4],h=Math.atan2(u-x,v-n),z=hypot(u-x,v-n)
  const r=13-dir*lane
  const xx=x+13*sin(h)+lane*cos(h),nn=n+13*cos(h)-lane*sin(h)
  seg(z-26,xx,nn,h,0)
  seg(PI*r/2,xx+(z-26)*sin(h),nn+(z-26)*cos(h),h,dir/r,dir)
 }
 return {len,pieces}
}
function locate(c){
 const path=c.path,a=path.pieces.find(u=>u.b>c.s)||path.pieces[0],s=c.s-a.a,k=a.k,h=a.h+k*s
 c.x=a.x+(k?(cos(a.h)-cos(h))/k:s*sin(h));c.n=a.n+(k?(sin(h)-sin(a.h))/k:s*cos(h))
 c.heading=h;c.signal=k?a.turn:a.b-c.s<32?path.pieces[1].turn:0;c.corner=k||a.b-c.s<22
}
export function populate(d){
 d.traffic=[];d.reservations=new Map()
 let seq=0
 for(let i=0;i<5;i++)for(const dir of [1,-1]){
  if(i&&dir<0)continue
  const outer=i===0,ix=i===0?0:i%2===0?2:0,iy=i<=2?0:2
  const path=circuit(grid[ix],grid[ix+(outer?4:2)],grid[iy],grid[iy+(outer?4:2)],dir,outer?5.58:1.9)
  let count=[5,8,11][d.settings.density]*(outer?2:1)
  for(let j=0;j<count;j++){
   const c={s:(j+.1+rand()*.68)*path.len/count,spin:0,type:seq%fleet.length,path,seq:seq++,v:9,target:11+rand()*8,brake:0,vx:0,passed:false}
   locate(c)
   if(hypot(c.x-d.x,c.n-d.n)<22||d.traffic.some(o=>hypot(c.x-o.x,c.n-o.n)<15))continue
   d.traffic.push(c)
  }
 }
}
function think(d){
 const queue=new Map()
 for(const c of d.traffic){
  c.sn=sin(c.heading);c.cs=cos(c.heading);c.aim=c.corner?7:c.target
  let x=Math.round(c.x/320)*320,n=Math.round(c.n/320)*320
  c.dist=hypot(x-c.x,n-c.n);c.k=x*1e4+n;c.ahead=(x-c.x)*c.sn+(n-c.n)*c.cs
  if(c.dist>65||c.ahead<-8)continue
  if(!queue.has(c.k))queue.set(c.k,[])
  queue.get(c.k).push(c)
 }
 for(const [id,arr] of queue){
  let a=d.reservations.get(id)
  if(!arr.includes(a)||a.ahead<-7||a.wait>5){
   a=arr.reduce((x,y)=>x.dist<y.dist?x:y)
   d.reservations.set(id,a)
  }
  for(let c of arr)if(a!==c&&c.ahead>9)c.aim=min(c.aim,max(0,(c.ahead-15)*.66))
 }
 for(const c of d.traffic){
  function avoid(x,n,v,h){
   let dx=x-c.x,dn=n-c.n,z=dx*c.sn+dn*c.cs,lat=abs(dx*c.cs-dn*c.sn)
   if(z<.1||z>52||lat>2.24)return
   let along=v*cos(h-c.heading)
   if(along<-.5&&lat>1.92)return
   const gap=z-5.9
   c.aim=min(c.aim,max(0,min(gap*.93,max(0,along)+(gap-1.1*c.v)*.62)))
  }
  for(const b of d.traffic)if(b!==c)avoid(b.x,b.n,b.v,b.heading)
  avoid(d.x,d.n,d.speed,d.heading)
 }
}
export function tickCity(d,dt,thinkNow){
 if(thinkNow)think(d)
 for(const c of d.traffic){
  c.brake=c.aim<c.v-.6||c.v<.4?.36:max(0,c.brake-dt)
  c.v+=max(-8*dt,min(2.3*dt,c.aim-c.v));c.wait=c.v<.35?(c.wait||0)+dt:0
  c.s=(c.s+dt*c.v)%c.path.len;locate(c);c.spin+=c.v*dt/fleet[c.type][6]
  const dx=c.x-d.x,dn=c.n-d.n
  if(abs(dx)>15||abs(dn)>15)continue
  const sn=sin(d.heading),cs=cos(d.heading)
  d.contact(c,dx*cs-dn*sn,dx*sn+dn*cs,c.heading-d.heading)
 }
}
