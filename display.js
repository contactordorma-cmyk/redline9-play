import {nav} from './district.js?v=12'
import {frame,clamp,mix,X} from './drive.js?v=10'
const pi=Math.PI,RED='#ff4935'
function circle(c,x,y,r,col){c.beginPath();c.arc(x,y,r,0,pi*2);c.fillStyle=col;c.fill()}
function label(c,x,y,size,txt,color='#fff',font='Barlow'){
 c.fillStyle=color;c.font=size+'px '+font+',sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(txt,x,y)
}
import {cockpit as drawCabin} from './cabin.js?v=12'
export class HUD{
 constructor(el,cockpit){this.ctx=el.getContext('2d',{willReadFrequently:true});this.c=cockpit.getContext('2d',{willReadFrequently:true});this.resize()}
 resize(){const d=this.reduced?Math.min(1,Math.sqrt(600000/(innerWidth*innerHeight))):Math.min(devicePixelRatio,1.5);this.w=innerWidth;this.h=innerHeight
 for(let c of [this.c,this.ctx]){c.canvas.width=this.w*d;c.canvas.height=this.h*d;c.scale(d,d)}
 this.touch=matchMedia('(pointer:coarse)').matches
 }
 draw(d,back,mirror){
 const c=this.ctx,w=this.w,h=this.h,spd=Math.round(d.speed*(d.settings.metric?3.6:2.23694))
 c.clearRect(0,0,w,h)
 if(!d.total&&d.settings.quality>=2&&d.speed>41&&d.cam!==1){
  const src=document.getElementById('world'),z=1+.013*clamp((d.speed-41)/38)
  c.save();c.globalAlpha=.15
  for(let j=0;j<2;j++){
   let a=j?.82:0
   c.drawImage(src,src.width*a,0,src.width*.18,src.height,(.5+(a-.5)*z)*w,(1-z)*h*.36,w*.18*z,h*z)
  }
  c.restore()
 }
 const cockpit=d.cam===1&&!back
 this.c.canvas.hidden=!cockpit
 if(cockpit)drawCabin(this.c,w,h,d,spd,mirror)
 // the 3D world draws real tyre smoke (atmos.js); this screen-space cloud is for compatibility graphics
 if(d.smoke>.018&&!back&&!d.cam&&!d.total&&!(performance.now()-(d.smoke3d||0)<300))tireCloud(c,w,h,d)
 impactFX(c,w,h,d)
 if(d.total)return
 if(d.damage&&d.cam===0&&!back&&d.impact?.glance){
  c.save();c.translate(w*.5+d.scrape*Math.min(w*.16,h*.163),h*.761);c.rotate(.21*d.scrape)
  c.fillStyle='#c7c3ad9c';for(let j=0;j<4;j++)c.fillRect(-12+j*4,2*j,22-j*3,1);c.restore()
 }
 const size=Math.min(w*.21,h*.298,292),mobile=this.touch,small=w<650
 const scale=small?Math.min(w/900,h/580):size/260
 const bottom=mobile?Math.min(140,Math.max(68,w*.125))+h*.04:Math.max(h*.035,document.fullscreenElement?0:64)
 const glow=!d.lineLock&&(d.limiter||d.rpm>d.spec.limit*.932)
 if(!cockpit||small){
 c.save();c.translate(w-143*scale-w*.025,h-bottom-116*scale);c.scale(scale,scale)
 let grad=c.createRadialGradient(0,0,0,0,0,145)
 grad.addColorStop(0,'#070a10ef');grad.addColorStop(.76,'#0a0b10bc');grad.addColorStop(1,'#090a1000')
 circle(c,0,0,145,grad)
 c.shadowColor='#0009';c.shadowBlur=this.reduced?0:5
 function arc(r,start,end,color,width){
 c.beginPath();c.arc(0,0,r,start,end);c.strokeStyle=color;c.lineWidth=width;c.stroke()
 }
 const s=.83*pi,a=1.34*pi
 arc(111,s,s+a,'#ffffff45',8)
 arc(111,s+a*8/9,s+a,'#ac2018',8)
 arc(111,s,s+a*d.rpm/d.spec.limit,glow?RED:'#fff',8)
 c.shadowBlur=0
 const marks=Math.round(d.spec.limit/1000)*5
 for(let i=0;i<=marks;i++){const t=s+a*i/marks
 c.rotate(t);c.fillStyle=i>=marks-5?RED:'#fffd';c.fillRect(i%5?96:92,-1,i%5?5:10,i%5?1:2.5);c.rotate(-t)
 if(i%5===0)label(c,Math.cos(t)*81,Math.sin(t)*81,14,i/5,i>=marks-5?RED:'#fff')
 }
 label(c,0,-24,18,d.lineLock?'LINE LOCK':d.launch?'LAUNCH':d.settings.automatic?(d.id?'AUTO':'PDK'):'MANUAL','#c9cbd2','Digits')
 label(c,-2,13,64,spd,'#fff','Race')
 label(c,0,49,15,d.settings.metric?'KM/H':'MPH')
 c.fillStyle=glow?'#ff3924':'#272931';c.beginPath();c.roundRect(-26,67,52,47,7);c.fill()
 label(c,-1,90,40,d.reverse?'R':d.free?'N':d.gear,'#fff','Race')
 label(c,-67,89,14,Math.round(d.rpm/10)*10,'#fff')
 label(c,62,89,14,'RPM','#d4d6db');c.restore()
 }
 if(glow&&!back){
 c.save();c.translate(w/2,h*.264);c.scale(scale,scale)
 c.fillStyle=d.cut>.062?'#ae0000df':'#ff412bea';c.beginPath();c.roundRect(-87,-17,174,34,5);c.fill()
 label(c,0,-1,22,d.free?'LIMITER':d.gear<d.spec.ratio.length?'SHIFT UP   E':'REDLINE','#fff','Race');c.restore()
 }
 if(d.spec.boost&&!back&&!cockpit){
  let x=w-145*scale-w*.025,y=h-bottom-251*scale
  c.fillStyle='#090d15bd';c.fillRect(x-75*scale,y,150*scale,22*scale);c.fillStyle='#53cdff';c.fillRect(x-75*scale,y+22*scale,150*scale*d.boost,4*scale)
  label(c,x,y+11*scale,13*scale,'BOOST   '+(d.boost*d.spec.boost).toFixed(2)+' BAR')
 }
 if(d.roam&&!back){
  if(d.map)nav(c,d,w/2,h*.526,Math.min(w,h)*.402,true)
  else if(!cockpit)nav(c,d,w*.039+85*scale,h-bottom-84*scale,82*scale)
 }else if(!small&&!back&&!cockpit){
 c.save();c.translate(w*.035+72*scale,h-bottom-37*scale);c.scale(scale,scale)
 const f=frame(d.s)
 function at(s,lane=0){const q=frame(s),dx=q.x-f.x,dz=q.z-f.z;return [clamp((dx*f.cos+dz*f.sin)*.62+lane*1.45,-73,124),-clamp(dx*f.sin-dz*f.cos,-60,300)*.62]}
 c.shadowColor='#04040c99';c.shadowBlur=this.reduced?0:7;c.lineJoin='round';c.lineCap='round'
 c.beginPath()
 for(let j=-38;j<=264;j+=4)c.lineTo(...at(d.s+j))
 c.strokeStyle='#090c13b5';c.lineWidth=21;c.stroke()
 c.shadowBlur=0;c.lineWidth=12;c.strokeStyle='#fff9';c.stroke()
 for(let v of d.traffic)if(v.s-d.s<256&&v.s-d.s>-36){const [x,y]=at(v.s,v.x);circle(c,x,y,3,'#161820')}
 c.translate(...at(d.s,d.offset));c.rotate(d.steer*.19)
 c.beginPath();c.moveTo(0,-14);c.lineTo(10,9);c.lineTo(0,5);c.lineTo(-10,9);c.closePath();c.fillStyle=RED;c.fill();c.strokeStyle='white';c.lineWidth=1.9;c.stroke();c.restore()
 }
 }
}
function impactFX(c,w,h,d){
 if(!d.impact)return
 const b=d.impact,t=d.total?(d.elapsed-.31)*.285:d.time-b.at
 if(t<0||t>1.6)return
 const x=w*(.5+(d.total?0:b.side*.159)),y=h*(d.total?.562:.756)
 c.save();c.translate(x,y);c.scale(h/740,h/740)
 const rand=i=>Math.abs(Math.sin(i*194.8+b.force)*3765.55)%1
 if(d.total){
  for(let i=0;i<20;i++){
   const dx=(rand(i)-.5)*201*t,dy=-t*(49+128*rand(i+2)),r=28+74*t*rand(i+3)
   let g=c.createRadialGradient(dx,dy,0,dx,dy,r)
   g.addColorStop(0,'#bcbcb938');g.addColorStop(1,'#afabb300');c.fillStyle=g;c.fillRect(dx-r,dy-r,2*r,2*r)
  }
 }
 const n=d.total?104:19
 for(let i=0;i<n;i++){
  const f=rand(i+41),vx=(rand(i+2)-.5)*(d.total?984:240),vy=-rand(i+10)*(d.total?421:174)
  const a=t*(.7+rand(i)*.87)
  if(a>(d.total?1.4:.56))continue
  const y0=a*vy+405*a*a,x0=vx*a
  c.globalAlpha=Math.max(0,1-a/(d.total?1.43:.54))
  if(i%3||!d.total){
   c.strokeStyle=i%2?'#ff8821':'#fff0a0';c.lineWidth=f*2.6+.65;c.beginPath();c.moveTo(x0,y0);c.lineTo(x0-vx*.044,y0-(vy+810*a)*.033);c.stroke()
  }else{
   c.save();c.translate(x0,y0);c.rotate(i+a*13)
   c.fillStyle=i%2?'#cfeafcbb':'#101318';c.beginPath();c.moveTo(-6,-4);c.lineTo(3,-8*f);c.lineTo(2,9*f);c.fill();c.restore()
  }
 }
 c.restore()
}

// Camera-facing translucent tire smoke. The texture is created once per session.
let puff
function tireCloud(c,w,h,d){
 if(!puff){
  puff=document.createElement('canvas');puff.width=puff.height=128
  const g=puff.getContext('2d')
  for(let j=0;j<20;j++){
   const x=64+Math.sin(j*7.32)*27,y=64+Math.cos(j*1.8)*23
   const grad=g.createRadialGradient(x,y,0,x,y,34)
   grad.addColorStop(0,'rgba(222,231,246,.38)');grad.addColorStop(1,'rgba(181,192,208,0)')
   g.fillStyle=grad;g.fillRect(0,0,128,128)
  }
 }
 c.save()
 const size=Math.min(h,w*.91)
 for(let s of [-1,1])for(let i=0;i<22;i++){
  const a=(d.time*(.52+.008*d.speed)+(i*.6180339+s*.21+1))%1
  const z=size*(.073+.53*a)
  const x=w*.5+s*size*(.136+a*(.135+.148*Math.cos(i)))+a*.12*size*Math.sin(i*3.31)
  const y=h*.835-size*a*(.09+.14*Math.cos(i*5.66))+.55*a*d.speed
  c.globalAlpha=Math.pow(1-a,1.25)*d.smoke*.7;c.drawImage(puff,x-z*.5,y-z*.5,z,z)
 }
 c.restore()
}
