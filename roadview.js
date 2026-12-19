import {specs} from './power.js?v=10'
import {freeRender} from './district.js?v=12'
import {covered,X,Y,frame,clamp,approach,isCity} from './drive.js?v=10'
import {painted,palm,facade,rng,sign} from './scenery.js?v=9'
import {landscape} from './environment.js?v=8'
const image=url=>new Promise((ok,fail)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=fail;i.src=url})
const TAU=Math.PI*2
const texture=(w,h,draw)=>painted(w,h,draw).image
import {fleet,lampPosition} from './fleet-spec.js?v=7'
import {tiles} from './traffic/tiles.js?v=7'
const angles=[0,4,8,13,19,26,34,44,56,70,88].map(v=>v*Math.PI/180)
const lamps=fleet.map((_,i)=>lampPosition(i))
function drawTraffic(ctx,atlas,a,reverse,chase,midX,focal,yaw,time,shadow){
 const car=a.car,i=car.type
 const side=reverse?-1:1
 const azimuth=Math.atan((midX-a.x)/focal)*side+(frame(car.s).yaw-yaw)+Math.atan2(car.vx,car.v)
 const angle=Math.min(Math.abs(azimuth),1.53)
 let j=0
 while(j<angles.length-1&&angle>(angles[j]+angles[j+1])*.5)j++
 const [sx,sy,w,h,dx,dy]=tiles[i][j+(reverse?22:chase?0:11)]
 const k=a.k
 const sa=Math.sin(angles[j]),ca=Math.cos(angles[j])
 const t=fleet[i],pitch=(chase?.073:.016)+(chase?.49:.118)*sa
 const footW=(t[2]*ca+t[3]*sa)*.62,footH=.09+Math.sin(pitch)*(.5*t[3]*ca+t[2]*.5*sa)
 const u=w/70.52,v=h/70.52
 const flip=(azimuth<0?-1:1)*side
 const W=t[2]*.5,L=t[3]*.5
 const dist=a.z,off=Math.abs(midX-a.x)/k
 // Project the near and far limits of the car, keeping the body rigid.
 const facing=Math.tan(Math.min(angle,1.37))
 const perspective=(W+L*facing)/(W*ca+L*sa)
 const outside=clamp((off-W)*1.4)*clamp((26-dist)/12)
 const far=dist/(dist+L),near=dist/Math.max(dist*.62,dist-L)
 const zoom=1+(near-1)*(1-outside)*clamp((25-dist)/14)
 const ratio=1+(far-1)*outside*clamp((7-dist)/5)*.67
 const yScale=k*zoom*ratio
 const xScale=yScale*Math.min(perspective,1.22)
 const offset=(dx+u)*(k*perspective*far-xScale)*outside
 ctx.save()
 ctx.translate(a.x+flip*offset,a.y)
 ctx.scale(flip*xScale,yScale)
 shadow(0,.026,footW,footH)
 ctx.drawImage(atlas,sx,sy,w,h,dx,dy,u,v)
 if(!reverse&&(car.brake>0||car.signal)){
  const [x,y,z]=lamps[i]
  for(const n of [-1,1]){
   const signal=car.signal===n*flip&&time%.72<.39
   if(!signal&&car.brake<=0)continue
   const xx=n*x*ca-z*sa,yy=(z*ca+n*x*sa)*Math.sin(pitch)-y*Math.cos(pitch)
   const g=ctx.createRadialGradient(xx,yy,0,xx,yy,.41)
   g.addColorStop(0,signal?'#ffad16':'#ff1906');g.addColorStop(.24,signal?'#ff7f008e':'#f20c0583');g.addColorStop(1,'#ff270000')
   ctx.fillStyle=g;ctx.globalCompositeOperation='lighter';ctx.fillRect(xx-.42,yy-.42,.84,.84)
  }
 }
 ctx.restore()
}
export class RoadView{
 constructor(canvas,progress){
 this.el=canvas;this.c=canvas.getContext('2d',{alpha:false,willReadFrequently:true});this.xcam=0;this.quality=1;this.fast=0;this.frames=0;this.cost=0;this.loaded=this.init(progress)
 }
 async init(progress){
 const [imgs,env]=await Promise.all([Promise.all(['alpine.jpg','coast.jpg',...Array.from({length:15},(_,i)=>'gt3/'+i+'.webp')].map(image)),landscape()])
 progress(4)
 this.skies=imgs.slice(0,2);this.angles=imgs.slice(2);this.sets=[this.angles];this.turntables=[]
 Object.assign(this,env)
 this.silhouettes=this.angles.map(i=>texture(i.width,i.height,(c,w,h)=>{c.drawImage(i,0,0);c.globalCompositeOperation='source-in';c.fillStyle='#071632';c.fillRect(0,0,w,h)}))
 this.palm=texture(384,768,c=>{c.scale(.75,.75);palm(c,512,1024)})
 this.brush=this.brushes[1]
 this.towers=[0,1,2,3].map(k=>texture(512,1024,(...a)=>facade(...a,k)))
 this.signs=[0,1].map(k=>texture(768,256,(...a)=>sign(...a,k)))
 this.cars=await Promise.all(fleet.map((_,k)=>image('traffic/'+k+'.webp')))
 this.resize();progress(6)
 }
 async select(id){
 const key=specs[id].img
 if(!this.sets[id])this.sets[id]=await Promise.all(Array.from({length:15},(_,i)=>image(key+'/'+i+'.webp?v=10')))
 this.angles=this.sets[id];this.id=id
 this.turntables[id]??=Array.from({length:24},(_,i)=>{const a=new Image();a.src=key+'/a'+i+'.webp?v=10';return a})
 }
 resize(){const ratio=Math.min(1.55,devicePixelRatio,Math.sqrt([580000,1050000,1760000,2470000,2470000][this.q??1]/(innerWidth*innerHeight)));this.w=this.el.width=Math.round(innerWidth*ratio*this.quality);this.h=this.el.height=Math.round(innerHeight*ratio*this.quality)}
 rearPreview(d){
 if(!this.reflection){
 const el=document.createElement('canvas')
 el.width=508;el.height=195
 this.reflection=Object.assign(Object.create(this),{el,w:el.width,h:el.height,c:el.getContext('2d',{alpha:false,willReadFrequently:true}),mini:true,xcam:0})
 }
 if(this.lastMirror==null||Math.abs(this.lastMirror-d.time)>(this.quality<.75?.146:.08)){
 this.lastMirror=d.time
 this.reflection.draw(d,0,true)
 }
 return this.reflection.el
 }
 draw(d,dt,reverse){
 if(!this.mini&&this.q!==d.settings.quality){this.q=d.settings.quality;this.quality=1;this.resize()}
 if(dt>0){
 this.cost+=dt
 if(++this.frames===12){
 if(this.cost>.31&&this.quality>.56){this.quality=Math.max(.55,this.quality*(this.cost>.52?.69:.84));this.resize()}
 else if(this.cost<.204&&this.quality<1&&++this.fast>8){this.quality=Math.min(1,this.quality*1.08);this.resize();this.fast=0}
 else if(this.cost>.205)this.fast=0
 this.frames=this.cost=0
 }
 }
 const c=this.c,W=this.w,H=this.h,sgn=reverse?-1:1
 if(!this.mini&&this.lastPose&&this.lastPose[0]===d&&d.speed<.01&&d.hurt===0&&!d.total&&!d.flash&&!d.limiter&&!d.signal&&this.lastPose[1]===d.cam&&this.lastPose[2]===reverse&&this.lastPose[3]===d.lights&&this.lastPose[4]===W&&this.lastPose[5]===d.braking&&this.lastPose[6]===d.s&&this.lastPose[7]===d.n&&Math.abs(d.surge)<.04&&d.time-this.lastPose[8]<.034)return
 this.lastPose=[d,d.cam,reverse,d.lights,W,d.braking,d.s,d.n,d.time]
 const chase=d.cam===0&&!reverse,v=d.speed/82,t=d.time,shake=(d.hurt*.024+v*v*.0013+(d.limiter?.0015:0))
 this.xcam=approach(this.xcam,d.offset,dt?10:500,dt||1)
 const camX=chase?this.xcam:d.offset+(d.cam===1?-.33:0),n=frame(d.s)
 const arm=chase?7.15+v*.55:0,s0=d.s-arm,camY=Y(s0)+(chase?3.1+v*.28:reverse?1.55:1.3)
 const focal=Math.min(H*.94,W*.87)*(1-v*.12),midX=W*.5+Math.sin(t*71)*H*shake
 const slope=n.slope*sgn
 const midY=H*(chase?.331:.396)+slope*focal+Math.sin(t*42)*shake*H+H*.0012*d.surge
 // The road is a free 2D curve (route.js): project through the car's local frame instead of assuming it runs along -z.
 const tilt=chase?(d.offset-camX)*.035:d.lateral*.009,dx=Math.tan(n.heading+Math.atan(tilt)),ox=n.x-arm*n.sin,oz=n.z+arm*n.cos
 function project(s,x=0,y=0){
 const q=frame(s),rx=q.x-ox,rz=q.z-oz,ahead=rx*n.sin-rz*n.cos,lat=rx*n.cos+rz*n.sin-ahead*tilt
 const z=ahead*sgn
 const k=focal/Math.max(.32,z)
 return {x:midX+(lat+x-camX)*k*sgn,y:midY+(camY-Y(s)-y)*k,k,z}
 }
 function poly(color,...v){c.fillStyle=color;c.beginPath();for(let j=0;j<v.length;j+=2)c.lineTo(v[j],v[j+1]);c.closePath();c.fill()}
 function strip(col,p,q,l,r,h=0,H=h){
 poly(col,p.x+p.k*l,p.y-p.k*h,q.x+q.k*l,q.y-q.k*h,q.x+q.k*r,q.y-q.k*H,p.x+p.k*r,p.y-p.k*H)
 }
 function ribbon(col,p,q,x,h,top){
 poly(col,p.x+p.k*x,p.y-p.k*h,q.x+q.k*x,q.y-q.k*h,q.x+q.k*x,q.y-q.k*top,p.x+p.k*x,p.y-p.k*top)
 }
 function shadow(x,y,w,h){
 c.save();c.translate(x,y);c.scale(w,h);const g=c.createRadialGradient(0,0,.27,0,0,1);g.addColorStop(0,'#05070af5');g.addColorStop(.7,'#0a090a99');g.addColorStop(1,'#13121500');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
 }
 c.globalAlpha=1
 if(d.roam)freeRender(this,d,reverse,shadow)
 else{
 const sky=this.skies[+d.city],sw=Math.max(focal*5.3,W*2),sh=sw*.5,xc=(((d.city?.605:.74)+(n.heading+Math.atan(tilt))/TAU+(reverse?.5:0))%1+1)
 c.fillStyle=d.city?'#72919c':'#586455';c.fillRect(0,0,W,H)
 const left=midX-sw*(xc%1)
 for(let i=-1;i<=1;i++)if(left+i*sw<W&&left+(i+1)*sw>0)c.drawImage(sky,left+i*sw,midY-sh/2,sw,sh)
 const skyMist=c.createLinearGradient(0,0,0,H*.68)
 skyMist.addColorStop(0,'#eaebed00');skyMist.addColorStop(.65,d.city?'#fde5bb33':'#d2daea2b');skyMist.addColorStop(1,'#394e4b20');c.fillStyle=skyMist;c.fillRect(0,0,W,H)
 const lean=this.mini||this.quality<.74
 const first=(reverse?Math.ceil(s0/2):Math.floor(s0/2))*2
 let cars=d.traffic.filter(x=>!d.total||x!==d.impact.car).map(x=>({car:x,...project(x.s,x.x)})).filter(a=>a.z>1&&a.z<296).sort((a,b)=>a.z-b.z)
 for(let step=this.mini?42:lean?83:145;step>=0;step--){
 const s=first+sgn*step*2,p=project(s),q=project(s+sgn*2),city=isCity(s)
 if(q.z<.6||q.z>310)continue
 let rand=rng(Math.imul(Math.round(s),172564083)+2386)
 const fade=clamp(1-Math.max(p.z-52,0)/320,.22,1)
 if(q.y<=H&&p.y>q.y-1){
 const y=Math.floor(q.y),dh=Math.min(H,Math.ceil(p.y)-y+1)
 if(dh>0){
 c.fillStyle=city?'#435d68':'#4c5138';c.fillRect(0,y,W,dh)
 if(!city&&p.z<145&&dh>0){
 c.drawImage(this.grass,0,((s%8+8)%8)*64,1024,128,0,y,W,dh)
 c.fillStyle='#282e2566';c.fillRect(0,y,W,dh)
 }else if(city){
 strip('#54565c',p,q,-13,13)
 strip('#697075',p,q,-11,11)
 }
 if(p.k<(lean?10:8)||this.mini){strip('#505057',p,q,-6.87,6.87)}
 else{
 c.save();c.beginPath();c.moveTo(p.x-p.k*6.8,p.y+1);c.lineTo(q.x-q.k*6.8,q.y-1);c.lineTo(q.x+q.k*6.8,q.y-1);c.lineTo(p.x+p.k*6.8,p.y+1);c.closePath();c.clip()
 c.fillStyle='#3c3d3e';c.fillRect(0,y,W,dh)
 const num=Math.min(lean?25:72,Math.ceil(dh/(lean?7:4)))
 for(let k=0;k<num;k++){
 const f=(k+.5)/num,x=q.x+(p.x-q.x)*f,m=q.k+(p.k-q.k)*f,sy=(s%8+8)%8/8
 c.drawImage(this.asphalt,0,sy*1024+(sgn>0?1-f:f)*251,1800,Math.min(250/num,1024-sy*1024-(sgn>0?1-f:f)*251),x-7.15*m,y+k*dh/num,14.3*m,dh/num+.9)
 }
 c.restore()
 }
 if((s%12+12)%12<4)for(let side of [-1,1])strip('#f2f1e7',p,q,side*1.9-.084,side*1.9+.084)
 if(!lean||p.z<46)for(let a of [-1,1]){
 strip('#b4aba090',p,q,6.22*a,6.61*a)
 strip('#1f273088',p,q,6.59*a,6.88*a)
 strip('#60616070',p,q,6.09*a,6.24*a)
 }
 strip(sgn>0?'#ffc040':'#f4f2e8',p,q,-6.05,-5.91)
 strip(sgn>0?'#f4f2e8':'#ffc040',p,q,5.91,6.05)
 if(!this.mini&&p.z>0&&q.z<110){
 const light=clamp(.31+.19*Math.sin(s*.093)+.14*Math.sin(s*.177))
 if(city&&Math.floor((s+4)/22)%3===1)strip('#0b142c5b',p,q,-6.7,6.7)
 if(!city&&!covered(s)&&p.z<(lean?36:78)){
 c.save()
 const ll=sgn===1?-1:1
 c.beginPath();c.moveTo(p.x-p.k*6.6,p.y+1);c.lineTo(q.x-q.k*6.6,q.y-1);c.lineTo(q.x+q.k*6.6,q.y-1);c.lineTo(p.x+p.k*6.6,p.y+1);c.closePath();c.clip()
 const mx=(p.x+q.x)*.5,mk=(p.k+q.k)*.5
 c.translate(mx,(p.y+q.y)*.5)
 c.scale(-ll*mk,Math.max(1,dh)*.5);c.rotate(1.31)
 c.globalAlpha=.27+light*.44
 for(let i=-2;i<=2;i++){const b=Math.floor(s/8)+i
 c.drawImage(this.shade[Math.abs(b)%5],(s-b*8)-4,-6,9,17)}
 c.restore()
 }
 }
 }
 }
 if(p.z<.65||p.y>H*4)continue
 c.globalAlpha=fade
 for(let sign of [-1,1]){
 const outside=sign*sgn
 if(covered(s))continue
 if(city){
 if(s%6===0&&p.z>1.5){
 const u=project(s,sign*(10.8+rand()*1.4)),h=u.k*(2+rand())
 c.drawImage(this.brush,u.x-h*1.58,u.y-h*.75,h*3.16,h*.76)
 }
 if(s%24===0&&p.z>5){
 const high=rand()*93+38,width=8+rand()*15
 const close=outside===1&&(Math.floor(s/128)%6<3)
 const a=project(s,sign*(close?55:14),-4),sz=a.k*width,th=a.k*high
 const x=outside===1?a.x:a.x-sz,y=a.y-th
 if(x<=W&&x+sz>0&&sz>1){
 c.drawImage(this.towers[Math.floor(rand()*4)],x,y,sz,th)
 const b=project(s+sgn*20,sign*(close?55:14),-4)
 poly('#22323ce6',a.x,y,a.x,a.y,b.x,b.y,b.x,b.y-high*b.k)
 for(let j=4;j<high;j+=4)poly('#ccdad62b',a.x,a.y-j*a.k,b.x,b.y-j*b.k,b.x,b.y-(j+.5)*b.k,a.x,a.y-(j+.5)*a.k)
 }
 }
 if(s%14===0&&p.z>3){
 const a=project(s,sign*9),h=a.k*(11+rand()*4)
 c.drawImage(this.palm,a.x-h*.27,a.y-h,h*.54,h)
 }
 if(s%32===0){
 const x=p.x+outside*p.k*7,m=p.k
 c.fillStyle='#303237';c.fillRect(x-.07*m,p.y-7.5*m,.14*m,7.5*m);c.fillRect(x,p.y-7.5*m,-3*m*outside,.17*m)
 c.fillStyle='#fff2da';c.fillRect(x-3*m*outside,p.y-7.34*m,m*.91*outside,m*.085)
 }
 }else{
 const steep=clamp(.36+sign*Math.cos(s*.008-.7))
 if(s%8===0&&p.z>3&&(!lean||p.z<100)){
 const distance=24+rand()*18
 const a=project(s,sign*distance),index=Math.floor(rand()*this.trees.length)
 const H=a.k*(13+rand()*17+steep*10),W=H*(index===4?1.16:index===3?.68:.5)
 c.drawImage(this.trees[index],a.x-W/2,a.y-H*.96,W,H)
 }
 if(s%8===0&&steep>.16&&p.z>3){
 const a=project(s,sign*(13.8+rand()*2)),h=a.k*(4+steep*14)*(.79+rand()*.52),w=h*1.55
 c.drawImage(this.rocks[+(rand()>.45)],a.x-(outside===1?w*.13:w*.87),a.y-h*.83,w,h)
 }
 if(s%4===0&&p.z>3&&rand()>.16){
 const o=project(s,sign*(11.5+rand()*10)),h=(7+rand()*13+steep*6)*o.k
 const index=Math.floor(rand()*6),w=h*(index===4?1.08:index===3?.69:.46)
 if(o.x+w>0&&o.x-w<W)c.drawImage(this.trees[index],o.x-w*.5,o.y-h*.94,w,h)
 }
 if(s%4===0&&p.z>1.6&&!this.mini&&(!lean||p.z<76)){
 const o=project(s,sign*(8.7+rand()*1.8)),b=(1.2+rand()*2.1)*o.k
 const sw=Math.min(b*1.32,Math.abs(o.x-p.x)-6.57*p.k)
 c.drawImage(this.brushes[Math.floor(rand()*3)],o.x-sw,o.y-b*.81,sw*2,b*.82)
 if(s%8===0){const u=project(s,sign*(12+rand()*4)),sz=u.k*(3.4+rand()*6)
 const tw=Math.min(sz*.66,Math.abs(u.x-p.x)-6.57*p.k);c.drawImage(this.trees[4],u.x-tw,u.y-sz*.92,tw*2,sz)}
 }
 }
 const l=outside*6.57
 if(s%4===0){c.fillStyle='#4a4e55';c.fillRect(p.x+p.k*(l-.074),p.y-.92*p.k,p.k*.148,p.k*.94)}
 if(city)ribbon('#798289',p,q,l,-.06,.79)
 else{
 ribbon('#252e32',p,q,l,.31,.89)
 if(lean&&p.z>26)continue
 for(let row of (p.z>45?[.52]:[.32,.52,.72])){
 ribbon('#8c9296',p,q,l,row,row+.151)
 ribbon('#d6d8d9',p,q,l,row+.048,row+.12)
 ribbon('#f5f1e9',p,q,l,row+.12,row+.145)
 }
 }
 ribbon('#c0c4c6',p,q,l,.78,.89)
 ribbon('#f6f3ec',p,q,l,.862,.907)
 if(s%8===0){c.fillStyle='#ffb52e';c.fillRect(p.x+p.k*(l-.087),p.y-p.k*.788,p.k*.174,p.k*.095)}
 if(!city&&s%16===0&&frame(s+sgn*10).bend*sign<-.003){
 const x=p.x+l*p.k,y=p.y-p.k*2.2
 c.fillStyle='#ffcf26';c.fillRect(x-.48*p.k,y,p.k,.99*p.k);labelTurn(c,x,y,p.k,outside)
 }
 }
 if(covered(s)){
  c.globalAlpha=1
  strip('#09121f80',p,q,-6.7,6.7,.04)
  strip(s%8?'#202630':'#282f3b',p,q,-7.1,7.1,6.72)
  for(const side of [-1,1]){
   ribbon(s%8?'#515b6a':'#687383',p,q,6.68*side,-.06,6.8)
   ribbon('#373e4b',p,q,6.61*side,0,.79)
   ribbon('#c2c4c6',p,q,6.61*side,.79,.84)
   ribbon('#ee9f3d',p,q,6.67*side,1.81,2)
   ribbon('#1f232d',p,q,6.67*side,5.3,5.57)
   if(!(s%8))strip('#fff3ce',p,q,4.4*side,4.89*side,6.62)
  }
  if(!covered(s-sgn*2)){
   c.fillStyle='#919ca5';c.fillRect(p.x-8*p.k,p.y-7.9*p.k,p.k*16,p.k*1.3)
   for(const side of [-1,1])c.fillRect(p.x+p.k*(side===1?6.66:-8),p.y-6.7*p.k,1.34*p.k,6.7*p.k)
  }
 }
 if(!covered(s)&&!reverse&&(s-86)%384===0){
 const k=p.k
 c.fillStyle='#545454'
 for(let side of [-1,1])c.fillRect(p.x+(side*7-.14)*k,p.y-7.4*k,.27*k,7.4*k)
 c.fillRect(p.x-7*k,p.y-7.4*k,14*k,.31*k)
 c.drawImage(this.signs[+city],p.x-4.5*k,p.y-8.2*k,9*k,3*k)
 }
 while(cars.length&&cars.at(-1).z>=p.z+5&&cars.at(-1).z>45){
 const a=cars.pop()
 drawTraffic(c,this.cars[a.car.type],a,reverse,chase,midX,focal,n.yaw,t,shadow)
 }
 c.globalAlpha=1
 }
 // Finish the near road before drawing the tires and contact shadows.
 while(cars.length){
  const a=cars.pop()
  drawTraffic(c,this.cars[a.car.type],a,reverse,chase,midX,focal,n.yaw,t,shadow)
 }
 }
 if(d.lights&&!reverse){
  c.save();c.translate(W*.5,H*(chase?.51:.63));c.scale(W*.29,H*.14)
  const g=c.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,'#fff0b537');g.addColorStop(1,'#fff7dc00')
  c.globalCompositeOperation='screen';c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
 }
 if(chase&&d.total&&this.turntables[d.id]){this.wreck(d,shadow);return}
 if(chase){
 const drift=clamp(d.roam?d.yawRate*5.8+(d.driftAngle||0)*6:d.lateral*.82+n.bend*d.speed*3.2+(d.driftAngle||0)*9,-7,7)
 const turn=Math.round(drift),img=this.angles[7-turn]
 const cw=Math.min(W*.7,H*(.692-.064*v)),ch=cw*.75
 const x=midX+(d.offset-this.xcam)*focal/7.15,y=H*.935+Math.sin(t*35)*v*1.04-d.heave*H*.25
 c.save()
 c.translate(x,y-ch*.413)
 c.rotate(-d.roll*.65-d.steer*v*.022+drift*.004)
 const ox=-cw*.5,oy=-ch*.587
 const cx=-drift*cw*.017
 // Sun-cast silhouette follows the yaw of the car and the aerofoil.
 c.save();c.translate(cx,ch*.151);c.scale(cw,ch);c.transform(1,0,-.32,1,0,0)
 c.rotate(drift*.029)
 c.fillStyle='rgba(2,12,29,.58)';c.beginPath()
 c.moveTo(-.14,-.29);c.quadraticCurveTo(.29,-.37,.36,-.21)
 c.lineTo(.357,-.09);c.lineTo(.4,-.064);c.lineTo(.397,-.045);c.lineTo(.343,-.057)
 c.lineTo(.347,.064);c.quadraticCurveTo(.365,.087,.361,.135)
 c.lineTo(.351,.24);c.quadraticCurveTo(.323,.285,.244,.29)
 c.lineTo(-.131,.29);c.quadraticCurveTo(-.237,.286,-.239,.123);c.lineTo(-.21,-.213);c.closePath()
 c.moveTo(.34,.115);c.lineTo(.49,.136);c.lineTo(.49,.105);c.lineTo(.5,.108)
 c.lineTo(.5,.224);c.lineTo(.49,.22);c.lineTo(.49,.2);c.lineTo(.337,.182);c.closePath()
 c.fill();c.restore()
 shadow(cx,ch*.192,cw*.392,ch*.244)
 shadow(cx,ch*.25,cw*.326,ch*.104)
 for(let side of [-1,1]){
 const wx=cx+cw*.193*side,wy=ch*(.296+side*turn*.004)
 c.fillStyle='#0a0b0e';c.beginPath();c.roundRect(wx-cw*.04,wy-cw*.098,cw*.08,cw*.094,cw*.018);c.fill()
 }
 c.drawImage(img,ox,oy,cw,ch)
 const sh=clamp(Math.sin(d.s*.078)*.6+Math.cos(d.s*.199)*.35-.36)*.31
 if(sh>.01&&!d.id){
 c.globalAlpha=sh
 c.drawImage(this.silhouettes[7-turn],ox,oy,cw,ch)
 c.globalAlpha=1
 }
 if((d.id===1||d.spec.gen>1)&&d.flash>0){
  c.save();c.globalCompositeOperation='lighter'
  const len=cw*(d.id===1?1:.45)*d.burst*Math.min(1,d.flash*10)*(.108+.016*Math.cos(d.time*160))
  for(let side of [-1,1]){
   const x=side*cw*(d.id===1?.106:.182)-drift*cw*.022,y=(d.id===1?.146:.238)*ch
   const g=c.createRadialGradient(x,y,0,x,y,cw*.148)
   g.addColorStop(0,'#ff9d3db5');g.addColorStop(1,'#fa420000');c.fillStyle=g;c.fillRect(x-cw*.15,y-cw*.15,cw*.3,cw*.3)
   const f=c.createLinearGradient(x,y,x,y+len)
   f.addColorStop(0,'#274bff');f.addColorStop(.24,'#c9e7ff');f.addColorStop(.53,'#ffda55');f.addColorStop(1,'#fa380000')
   c.fillStyle=f;c.beginPath();c.moveTo(x-.028*cw,y);c.lineTo(x+.028*cw,y);c.lineTo(x+len*.18,y+len);c.lineTo(x,y+len*.67);c.lineTo(x-.18*len,y+1.1*len);c.fill()
  }
  c.restore()
 }
 if(d.signal&&d.time%.7<.35){c.fillStyle='#ffb219';c.fillRect((.241*d.signal-drift*.023)*cw-.032*cw,ch*.047,.06*cw,.018*ch)}
 if(d.braking){
 c.globalCompositeOperation='lighter'
 for(let side of [-1,1]){
 const xx=side*cw*.195-drift*cw*.023,yy=ch*(.068+side*drift*.01)
 const g=c.createRadialGradient(xx,yy,0,xx,yy,cw*.10)
 g.addColorStop(0,'#ff1506de');g.addColorStop(1,'#ff190000');c.fillStyle=g;c.fillRect(xx-.11*cw,yy-.11*cw,.22*cw,.22*cw)
 }
 if(!d.id)c.fillStyle='#ff2d19';if(!d.id)c.fillRect(-.09*cw-drift*cw*.024,-.213*ch,.18*cw,.006*ch)
 }
 c.restore()
 }
 }
 wreck(d,shadow){
 const c=this.c,W=this.w,H=this.h,b=1-Math.exp(-1.05*d.elapsed)
 const side=d.impact.side
 let idx=Math.round(10-6*b)
 if(d.impact.front<0)idx=12-idx
 const img=this.turntables[d.id][(idx+24)%24]
 if(!img?.naturalWidth)return
 const car=d.impact.car,scale=Math.min(.59*W,.99*H)*(1-.23*b)
 c.save();c.translate(W*.5,H*(.76-.052*b));c.scale(side,1)
 const cx=(car?.224:0)*scale*d.impact.front+Math.max(0,1-d.elapsed/.35)*scale*.17
 if(car){
  const [x,y,w,h]=tiles[car.type][(d.roam?22:0)+Math.min(10,5+Math.round(b*5))],width=scale*(.49+b*.38)
  c.save();c.translate(-cx*1.34,-scale*.13);c.rotate(-b*.07)
  c.scale(d.roam?-1:1,1);shadow(0,0,width*.53,width*.078)
  c.drawImage(this.cars[car.type],x,y,w,h,-width/2,-width*h/w,width,width*h/w);c.restore()
 }
 shadow(cx,0,scale*.36,scale*.075)
 c.translate(cx,0);c.rotate(-.085*b)
 c.drawImage(img,-scale/2,-scale*.494,scale,scale*.559)
 c.restore()
 }
}
function labelTurn(c,x,y,k,sign){
 c.save();c.translate(x,y);c.scale(k*sign,k);c.strokeStyle='#101415';c.lineWidth=.22;c.beginPath();c.moveTo(.16,.035);c.lineTo(-.19,.5);c.lineTo(.16,.96);c.stroke();c.restore()
}
