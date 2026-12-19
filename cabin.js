import {nav} from './district.js?v=11'
import {frame,X,clamp} from './drive.js?v=10'
import {specs} from './power.js?v=10'
import {character,equipped,watch} from './profile.js?v=9'
import {drawWatch} from './watches.js?v=8'
import {windscreen} from './glass.js?v=1'
// First-person arms gripping the rim at a quarter to three, with the equipped
// jacket sleeve, skin tone and watch on the left wrist.
function arms(c,cx,cy,R,rot,d){
 const ch=character(),top=equipped('top'),sleeve=top?.color||'#1a1a1c',skin=ch.skin
 for(const side of [-1,1]){
  const th=(side<0?Math.PI+.28:-.28)+rot,hx=cx+Math.cos(th)*R,hy=cy+Math.sin(th)*R
  const sx=cx+side*430,sy=cy+470,ex=(sx+hx)/2+side*70,ey=(sy+hy)/2+60
  const wx=hx+(ex-hx)*.2,wy=hy+(ey-hy)*.2
  c.lineCap='round'
  c.strokeStyle='#0008';c.lineWidth=84;c.beginPath();c.moveTo(sx,sy+6);c.quadraticCurveTo(ex,ey+6,wx,wy+6);c.stroke()
  const g=c.createLinearGradient(sx,sy,hx,hy);g.addColorStop(0,shade(sleeve,-.35));g.addColorStop(.6,sleeve);g.addColorStop(1,shade(sleeve,.12))
  c.strokeStyle=g;c.lineWidth=76;c.beginPath();c.moveTo(sx,sy);c.quadraticCurveTo(ex,ey,wx,wy);c.stroke()
  if(top?.trim){c.strokeStyle=top.trim;c.lineWidth=8;c.beginPath();c.moveTo(sx+side*10,sy);c.quadraticCurveTo(ex+side*10,ey,wx,wy);c.stroke()}
  // cuff, wrist and hand wrapped over the rim
  const a=Math.atan2(hy-wy,hx-wx)
  c.save();c.translate(wx,wy);c.rotate(a)
  c.fillStyle=shade(sleeve,-.2);c.beginPath();c.roundRect(-14,-36,22,72,10);c.fill()
  c.fillStyle=skin;c.beginPath();c.roundRect(4,-24,34,48,14);c.fill()
  if(side<0){c.save();c.rotate(-Math.PI/2);drawWatch(c,watch(),0,22,17,new Date(),true);c.restore()}
  c.restore()
  c.save();c.translate(hx,hy);c.rotate(th+Math.PI/2)
  // Back of the hand over the rim, fingers curling round it, thumb along the inside.
  const dark=shade(skin,-.32),hg=c.createLinearGradient(0,-34,0,20);hg.addColorStop(0,shade(skin,.14));hg.addColorStop(1,shade(skin,-.18))
  c.fillStyle=dark;for(let i=0;i<4;i++){const fx=(i-1.5)*14.5;c.beginPath();c.roundRect(fx-7.5,-6,15,36-Math.abs(i-1.5)*4,7.5);c.fill()}
  c.fillStyle=hg;for(let i=0;i<4;i++){const fx=(i-1.5)*14.5;c.beginPath();c.roundRect(fx-6.5,-8,13,33-Math.abs(i-1.5)*4,6.5);c.fill()}
  c.fillStyle=hg;c.beginPath();c.roundRect(-31,-40,62,40,[18,18,10,10]);c.fill()
  c.strokeStyle=dark;c.lineWidth=1.5
  for(let i=0;i<4;i++){const fx=(i-1.5)*14.5;c.beginPath();c.arc(fx,-4,4.5,Math.PI*1.1,Math.PI*1.9);c.stroke()}
  c.save();c.translate(-side*24,2);c.rotate(-side*.9);c.fillStyle=hg;c.beginPath();c.roundRect(-8,-4,16,34,8);c.fill();c.strokeStyle=dark;c.stroke();c.restore()
  c.restore()
 }
}
function shade(hex,k){
 const n=parseInt(hex.replace('#','').slice(0,6),16),f=v=>Math.max(0,Math.min(255,Math.round(k>0?v+(255-v)*k:v*(1+k))))
 return 'rgb('+f(n>>16)+','+f(n>>8&255)+','+f(n&255)+')'
}
const dash=new Image();dash.src='inside.webp'
const TAU=Math.PI*2,red='#ff493c'
function grad(c,x,y,u,v,...colors){const g=c.createLinearGradient(x,y,u,v);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g}
function path(c,d,fill){const b=new Path2D(d);c.fillStyle=fill;c.fill(b);return b}
function line(c,d,col,width){c.strokeStyle=col;c.lineWidth=width;c.stroke(new Path2D(d))}
function disk(c,x,y,r,col){c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=col;c.fill()}
function box(c,x,y,w,h,b,col){c.beginPath();c.roundRect(x,y,w,h,b);c.fillStyle=col;c.fill()}
function word(c,x,y,size,val,col='#fff',font='Barlow'){
 c.fillStyle=col;c.font=size+'px '+font+',sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(val,x,y)
}
const texture=document.createElement('canvas')
texture.width=texture.height=180
const grain=texture.getContext('2d'),data=grain.createImageData(180,180)
for(let j=0;j<data.data.length;j+=4){let color=Math.random()<.5?255:0;data.data[j]=data.data[j+1]=data.data[j+2]=color;data.data[j+3]=Math.random()*16}
grain.putImageData(data,0,0)

function sideMirror(c,side,m){
 c.save()
 path(c,'M193 522 Q263 506 311 610 L235 644 L134 568Z',grad(c,65,534,75,594,'#c9d2dc','#3a434c','#08090a'))
 path(c,'M11 512 Q-4 443 38 436 Q164 416 229 458 Q261 486 232 551 Q134 599 39 559 Q19 550 11 512Z',grad(c,80,428,80,578,'#eff1fc','#f9fcff','#a1b1c5','#43505f','#131820'))
 path(c,'M15 510 Q9 453 44 448 Q163 428 221 469 Q246 493 224 547 Q141 588 49 553 Q25 542 15 510Z','#0d1118')
 const glass=path(c,'M23 510 Q16 458 50 455 Q162 439 215 474 Q239 495 219 542 Q137 580 54 547 Q34 538 23 510Z','#445461')
 c.clip(glass)
 if(m){c.save();if(!side){c.translate(248,0);c.scale(-1,1)}c.drawImage(m,side?59:m.width-222,22,163,106,14,444,225,125);c.restore()}
 c.fillStyle=grad(c,0,448,0,566,'#e1f4ff55','#6a99c933','#11213599');c.fillRect(8,429,241,155)
 path(c,'M198 454 Q175 508 218 569 L260 570 L250 458Z',grad(c,185,500,242,500,'#bfcfdb','#3f5060','#0d1117'))
 c.restore()
}
function border(c,m,ratio){
 for(const side of [false,true]){
  c.save()
  if(side){c.translate(1800,0);c.scale(-1,1)}
  const pillar='M-63 -29 L94 -29 Q169 163 270 385 Q328 515 439 650 L275 711 Q253 583 184 452 Q94 270 -60 125Z'
  path(c,pillar,grad(c,97,400,257,318,'#060809','#202531','#2a2d33','#18191e','#0f1115','#070808','#2b3034'))
  path(c,pillar,c.createPattern(texture,'repeat'))
  line(c,'M93 -26 Q169 163 270 385 Q328 515 439 650','#080809',11)
  line(c,'M99 -26 Q174 163 275 385 Q334 515 444 650','#8d98a7',2.8)
  line(c,'M-5 172 Q219 411 278 635','#090c0f',10)
  line(c,'M-6 182 Q220 418 273 639','#8d96a3',2.8)
  c.setLineDash([6,6]);line(c,'M-3 136 Q193 347 299 610','#73767a80',1.4);c.setLineDash([])
  path(c,'M-4 179 Q212 414 271 633 L-6 685Z',grad(c,0,245,120,646,'#6285a363','#7a9dc330','#19314a73'))
  c.save()
  c.translate(0,563)
  c.scale(1,clamp(ratio*.52,.32,1.2))
  c.translate(0,-563)
  sideMirror(c,side,m)
  c.restore()
  path(c,'M-10 620 Q168 601 305 555 Q389 613 565 805 V915 H-10Z',grad(c,80,568,124,828,'#15171b','#414450','#17191f','#080b0e','#272832'))
  line(c,'M0 622 Q184 598 305 557','#06080a',9)
  line(c,'M0 632 Q179 609 304 568','#717982',2.5)
  c.setLineDash([6,4]);line(c,'M0 655 L325 580','#a53431',2);c.setLineDash([])
  c.restore()
 }
 const roof='M-5 -5 H1805 V129 Q1712 79 1562 65 Q891 10 232 65 Q88 79 -5 129Z'
 path(c,'M-5 -5 H1805 V250 Q906 202 -5 250Z',grad(c,0,36,0,229,'#02102093','#607e8d19','#64849500'))
 path(c,roof,'#111317');path(c,roof,c.createPattern(texture,'repeat'))
 line(c,'M0 128 Q88 79 232 65 Q891 10 1562 65 Q1712 79 1800 129','#060709',9)
 line(c,'M0 122 Q88 73 232 59 Q891 4 1562 59 Q1712 73 1800 123','#4b535b',1.9)
}
function rear(c,m){
 c.save();c.translate(1185,92);c.rotate(-.014)
 path(c,'M-46 -102H76L48 -26H-19Z','#0d1014')
 box(c,-193,-52,386,104,23,grad(c,0,-52,0,52,'#4f5356','#08090b','#131519'))
 box(c,-189,-49,378,98,21,'#080a0b')
 c.save();c.beginPath();c.roundRect(-180,-40,360,80,14);c.clip()
 if(m){c.scale(-1,1);c.drawImage(m,40,37,m.width-80,85,-181,-41,362,82)}
 c.fillStyle=grad(c,0,-42,0,44,'#293c517a','#38587b14','#061120ab');c.fillRect(-182,-44,364,88)
 line(c,'M-151 21 Q0 16 151 21','#0c1014',5)
 line(c,'M-101 21 L-110 49 M101 21 L110 49','#121419',4)
 c.restore();disk(c,0,45,1.6,'#99ecd0');c.restore()
}
function instruments(c,d,speed){
 disk(c,679,268,202,grad(c,671,159,673,395,'#0b0d12','#090a0d','#191b20','#090a0e'))
 path(c,'M465 218 Q459 84 661 66 Q818 49 879 174 L881 237Z','#0b0d12')
 path(c,'M539 294Q677 270 821 297L839 334Q682 299 522 334Z','#08090c')
 for(const x of [574,807]){disk(c,x,163,48,'#474e54');disk(c,x,163,46.8,'#070a0f')}
 word(c,584,159,18,d.settings.automatic?'PDK':'MANUAL','#fff','Digits');word(c,584,181,10,'GT3 RS','#ced8e0')
 word(c,793,161,20,Math.round(d.rpm/10)*10,d.rpm>8280?red:'#fff','Digits');word(c,793,181,10,'RPM','#c8d0da')
 c.save();c.translate(689,154)
 disk(c,0,0,64,grad(c,0,-64,0,64,'#586169','#0e0f12','#92979c'))
 disk(c,0,0,60,grad(c,0,-60,0,60,d.rpm>8350?'#982216':'#1d2227','#030406','#101418'))
 for(let i=0;i<=45;i++){
  let a=2.49+i*.098,r=i%5===0?46:51,col=i>=40?red:'#edeff1'
  c.save();c.rotate(a);c.fillStyle=col;c.fillRect(r,-.9,55-r,i%5===0?1.9:1.2);c.restore()
  if(i%5===0)word(c,Math.cos(a)*40,Math.sin(a)*40,11,i/5,col)
 }
 c.save();c.rotate(2.49+d.rpm*.00049);path(c,'M-11 -2 L56 -1 L56 1 L-11 2Z',red);c.restore()
 disk(c,0,-4,18,'#15171b');word(c,0,-6,26,d.reverse?'R':d.free?'N':d.gear,'#fff','Race')
 word(c,0,22,16,speed+(d.settings.metric?' KM/H':' MPH'),'#ebf2ff','Digits')
 c.restore()
 for(let j=0;j<11;j++)box(c,632+11*j,208,8.3,4,1.5,d.rpm<4750+j*365?'#272a2f':j<5?'#a1ff7e':j<8?'#ffdb3d':'#ff3126')
}
function navigation(c,d){
 c.save();c.clip(new Path2D('M918 151L1188 159Q1203 164 1194 204L1188 246L905 244Z'))
 c.fillStyle='#0c111b';c.fillRect(890,144,334,123)
 c.strokeStyle='#47617e42';c.lineWidth=1.1
 for(let i=0;i<23;i++){c.beginPath();c.moveTo(900+i*17,144);c.lineTo(845+i*17,260);c.stroke()}
 for(let i=0;i<10;i++){c.beginPath();c.moveTo(910,137+i*19);c.lineTo(1200,178+i*19);c.stroke()}
 if(d.roam){nav(c,d,1083,197,56);c.restore();return}
 const p=frame(d.s),map=(s,l=0)=>{const q=frame(s),dx=q.x-p.x,dz=q.z-p.z;return [1104+clamp((dx*p.cos+dz*p.sin)*.49+l*1.6,-72,97),223-clamp(dx*p.sin-dz*p.cos,-120,400)*.26]}
 c.beginPath();for(let j=-100;j<364;j+=4)c.lineTo(...map(d.s+j))
 c.strokeStyle='#35404d';c.lineWidth=13;c.stroke();c.strokeStyle='#93afc2';c.lineWidth=4;c.stroke()
 for(const v of d.traffic)if(v.s>=d.s-65&&v.s<=d.s+322)disk(c,...map(v.s,v.x),2.3,'#fff7ce')
 c.save();c.translate(...map(d.s,d.offset));path(c,'M0 -10L7 6L0 3L-7 6Z','#ff4430');c.restore()
 c.fillStyle=grad(c,927,174,1067,174,'#080d13','#0b0f18ee','#0b0f1800');c.fillRect(900,147,190,105)
 c.textAlign='left';c.textBaseline='middle';c.font='18px Digits';c.fillStyle='#fff';c.fillText(d.zone,939,188)
 c.font='12px Barlow';c.fillStyle='#b1bfd2';c.fillText((d.meters/(d.settings.metric?1000:1609.344)).toFixed(2)+(d.settings.metric?' KM':' MI'),939,213)
 c.restore()
}
function wheel(c,a,d){
 c.save();c.translate(679,268);c.rotate(a*.73);c.scale(1.012,1.012);c.translate(-679,-268)
 const p=new Path2D();p.ellipse(679,268,231,230,0,0,TAU);p.moveTo(867,268);p.ellipse(679,268,188,185,0,0,TAU,true)
 c.save();c.clip(p,'evenodd');c.drawImage(dash,0,0);c.restore()
 c.clip(new Path2D('M476 240L598 225Q681 192 764 224L870 237L861 313L830 318L820 361L781 383L734 366L717 473H646L636 371L600 401L555 386L541 341L486 314Z'))
 c.drawImage(dash,0,0)
 if(d.id){
  disk(c,679,284,53,grad(c,651,240,703,338,'#27292b','#0c0d10','#252729'))
  if(d.id===1){path(c,'M654 264Q679 254 704 264L699 297L679 315L659 297Z','#d4ad4b');path(c,'M657 266Q679 258 701 266L696 295L679 311L662 295Z','#111214');word(c,679,282,16,'SVJ','#f9cf67','Race')}
  else {word(c,679,272,21,'GT','#e4e5ea','Race');word(c,679,294,32,'R','#ff2c19','Race')}
 }
 c.restore()
}
// At night and in heavy rain the cabin is lit by its instruments, not the sky (d.cabinDim comes from atmos.js).
export function cockpit(c,w,h,d,speed,mirror){
 cabin(c,w,h,d,speed,mirror)
 const dim=d.cabinDim||0
 if(dim>.02){c.save();c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='source-atop';c.fillStyle='rgba(5,8,16,'+(dim*.64).toFixed(3)+')';c.fillRect(0,0,c.canvas.width,c.canvas.height);c.restore()}
}
function cabin(c,w,h,d,speed,mirror){
 c.clearRect(0,0,w,h)
 windscreen(c,w,h,d) // rain and wipers on the glass, behind everything the cabin draws next
 if(!dash.naturalWidth)return
 const narrow=w/h<1.27
 const k=narrow?Math.min(h/910,w/991):Math.min(w/1460,h/785)
 const x=w*(narrow?.5:.461)-679*k,top=h-(narrow?390:355)*k
 c.save();c.scale(w/1800,h/900)
 border(c,mirror,w/h)
 if(!narrow)rear(c,mirror)
 c.restore()
 if(d.spec.gen>1){
  loadInterior(d.id)
  if(trims[d.id].every(i=>i.naturalWidth))return driverView(c,w,h,d,speed,narrow,k)
 }
 c.save();c.translate(x,top);c.scale(k,k)
 const l=-x/k,r=(w-x)/k
 // Scale just the outer door trim, keeping the wheel and instruments circular.
 const left=Math.min(0,l-1),right=Math.max(1440,r+1)
 c.save()
 c.clip(new Path2D('M'+left+' 202 Q121 169 273 129 L342 125 L398 113 Q440 92 479 87 Q640 53 844 74 L928 78 Q939 76 947 61 Q971 34 997 65 L1007 76 Q1227 80 '+right+' 111 V812 H'+left+' Z'))
 c.drawImage(dash,0,0,184,812,left,0,185-left,812)
 c.drawImage(dash,184,0,1036,812,184,0,1037,812)
 c.drawImage(dash,1220,0,220,812,1220,0,right-1220,812)
 c.restore()
 navigation(c,d);if(d.id)sportDash(c,d,speed);else instruments(c,d,speed)
 paddles(c,d);wheel(c,d.steer,d)
 if(d.settings.hands!==false)arms(c,679,268,206,d.steer*.73,d)
 c.restore()
}
function sportDash(c,d,speed){
 const l=d.id===1,col=l?'#ffbd42':'#88caff',rpm=d.rpm/d.spec.limit
 path(c,'M444 225L508 107Q524 84 566 82H796Q831 86 840 101L915 245H453Z',grad(c,0,80,0,228,'#252831','#0b0d11','#1a1d22'))
 path(c,'M478 230L530 110Q535 99 566 99H793Q817 99 825 114L884 230Z','#060910')
 const k=d.reverse?'R':d.free?'N':d.gear
 if(l){
  for(let i=0;i<34;i++){
   c.fillStyle=i<34*rpm?i>=29?'#ff3517':col:'#2b3037'
   c.fillRect(561+i*7,139-Math.min(21,i*1.23),5,8)
  }
  word(c,678,177,54,k,col,'Race')
  word(c,598,172,30,speed,'#fff','Digits')
  word(c,598,195,12,d.settings.metric?'KM/H':'MPH')
  word(c,754,175,23,Math.round(d.rpm),'#fff','Digits')
  word(c,755,194,11,'RPM')
  word(c,680,206,11,'CORSA',col)
 }else{
  for(let [x,z,p,label] of [[582,39,d.boost,'BOOST'],[680,60,rpm,'RPM'],[778,39,d.speed/94,'SPEED']]){
   disk(c,x,167,z,'#262d32');disk(c,x,167,z-2,'#070a0d')
   for(let i=0;i<=30;i++){c.save();c.translate(x,167);c.rotate(2.27+4.9*i/30);c.fillStyle=i>25?'#ff370c':'white';c.fillRect(z-8,0,i%5?3:6,1);c.restore()}
   c.save();c.translate(x,167);c.rotate(2.27+4.9*p);c.fillStyle='#ff3523';c.fillRect(z*.38,-1,z*.53,2);c.restore()
   word(c,x,179,10,label,col)
  }
  word(c,582,157,16,(1.67*d.boost).toFixed(2));word(c,680,155,30,k,'white','Race');word(c,778,157,18,speed)
  word(c,680,201,14,Math.round(d.rpm))
 }
}
function paddles(c,d){
 for(let s of [-1,1]){
  const push=d.shiftTime>0&&d.shifting===s
  c.save();c.translate(679+s*152,190+(push?11:0));c.rotate(.24*s)
  box(c,-12,-49,25,99,6,grad(c,-13,0,13,0,'#777f84','#23252b','#55595d','#17181b'))
  word(c,0,-30,19,s===1?'+':'−',push?'#ff5b34':'white');c.restore()
 }
}

// The instrument glass and navigation are live surfaces between two Cycles passes.
const trims={}
export function loadInterior(id){
 if(specs[id].gen<2)return
 const key=specs[id].img
 trims[id]??=['cockpit','wheel'].map(n=>{const a=new Image();a.src=key+'/'+n+'.webp';return a})
}
function driverView(c,w,h,d,speed,narrow,k){
 const K=d.spec.key,bmw=K==='m5',lex=K==='rcf',ford=K==='gt',vette=K==='zr1x',audi=K==='r8',kgg=K==='jesko'
 const [trim,wheel]=trims[d.id],r=d.rpm/d.spec.limit,gear=d.reverse?'R':d.free?'N':d.gear
 const color=bmw?'#51b6ff':lex?'#fe8341':vette?'#ffcf3a':audi?'#ff3b30':kgg?'#8fd8ff':'#49dbea'
 const top=h-(narrow?432:405)*k+d.surge*.48-d.heave*230
 c.save();c.translate(w*(narrow?.5:.451)-779*k,top);c.scale(k,k)
 const extra=Math.max(0,w/k-1540)
 c.drawImage(trim,0,0,1800,500)
 // Extend only the door panels on ultrawide monitors.
 c.drawImage(trim,0,0,6,640,-extra,0,extra+1,500)
 c.drawImage(trim,2298,0,6,640,1799,0,extra+1,500)
 c.save()
 if(ford){c.translate(1240,363);c.scale(.94,1.24)}
 else {c.translate(1250,154);c.scale(1.08,.99)}
 c.translate(-1051,-197);navigation(c,d);c.restore()
 const u=d.settings.metric?'KM/H':'MPH'
 function dial(x,y,rad,p,txt,unit,main){
  disk(c,x,y,rad,grad(c,x,y-rad,x,y+rad,'#131f28','#030506','#10161c'))
  c.save();c.translate(x,y)
  for(let j=0;j<=40;j++){
   const a=2.29+j*.12
   c.save();c.rotate(a)
   c.fillStyle=j>35&&main?red:j/40<p?color:'#606a76';c.fillRect(rad-9,-1,j%5?4:9,2.9);c.restore()
   if(j%5===0)word(c,(rad-16)*Math.cos(a),(rad-16)*Math.sin(a),10,main?j/5:Math.round(j*(d.settings.metric?8:5)))
  }
  c.save();c.rotate(2.29+4.8*p)
  path(c,'M28 2 L'+(rad-4)+' 0 L28 -2 Z',main?'#ff4426':'white');c.restore()
  word(c,0,-5,main?36:31,txt,r>.925&&main?red:'white','Digits')
  word(c,0,21,12,unit,color)
  c.restore()
 }
 if(bmw){
  box(c,582,121,394,143,23,grad(c,0,122,0,266,'#101722','#07080b','#172436'))
  for(let side of [-1,1]){
   c.save();c.translate(779,172);c.scale(side,1)
   path(c,'M30 -43H130L159 -9L124 42H61L113 32L143 -8L123 -40Z',grad(c,60,-40,120,38,'#174474','#54c3ff','#e32a23'));c.restore()
  }
  for(let i=0;i<28;i++)box(c,665+8.28*i,136,6.4,6,1,i/28<r?i>23?red:color:'#313643')
  word(c,779,174,44,gear,r>.94?red:'#fff','Race')
  word(c,681,171,36,speed,'white','Digits');word(c,681,198,12,u,color)
  word(c,875,173,28,Math.round(d.rpm),'white','Digits');word(c,875,198,12,'RPM',color)
  word(c,779,207,12,'M5   /   '+(d.boost*1.43).toFixed(2)+' BAR')
 }else if(lex){
  box(c,578,131,403,122,24,'#070809')
  dial(779,181,78,r,gear,Math.round(d.rpm)+' RPM',true)
  word(c,670,177,34,speed,'white','Digits');word(c,670,201,12,u,color)
  word(c,884,167,23,'F',color,'Race');word(c,878,194,12,d.launch?'LAUNCH':'SPORT S+')
 }else if(vette){
  // Wide digital cluster: sweeping tach, hybrid charge and boost bars.
  box(c,568,124,422,138,20,grad(c,0,124,0,262,'#120b0b','#050506','#1c1012'))
  for(let i=0;i<40;i++){
   const a=Math.PI*(1.08+.84*i/39),x=779+168*Math.cos(a),y=262+118*Math.sin(a)
   box(c,x-3,y-5,6,10,1,i/40<r?i>34?red:color:'#33302c')
  }
  word(c,779,193,50,gear,r>.94?red:'#fff','Race')
  word(c,779,232,24,speed,'white','Digits');word(c,779,251,10,u,color)
  const e=clamp(1-d.speed/40)*(d.throttle)
  box(c,598,220,70,6,2,'#2a2a2a');box(c,598,220,70*clamp(.35+.65*e),6,2,'#5fd4ff');word(c,633,238,10,'e-AWD')
  box(c,890,220,70,6,2,'#2a2a2a');box(c,890,220,70*d.boost,6,2,color);word(c,925,238,10,(d.boost*d.spec.boost).toFixed(1)+' BAR')
  word(c,610,150,13,'ZR1X',color,'Race');word(c,948,150,11,Math.round(d.rpm),'white','Digits')
 }else if(audi){
  // Virtual-cockpit style: big central tach with digital speed inside.
  box(c,572,123,414,140,22,'#060607')
  dial(779,190,84,r,speed,u,true)
  word(c,665,165,38,gear,r>.94?red:'#fff','Race');word(c,665,190,11,'GEAR',color)
  word(c,884,165,20,Math.round(d.rpm),'white','Digits');word(c,884,190,11,d.launch?'LAUNCH':'RPM',color)
 }else if(kgg){
  // Minimal low display: shift lights, gear and speed.
  box(c,604,132,350,116,16,grad(c,0,132,0,248,'#0b1014','#040506','#0d1418'))
  for(let i=0;i<15;i++)disk(c,660+17*i,150,5,i/15<(r-.6)/.38?i>11?red:i>7?'#ffd23a':'#5dff7b':'#20262b')
  word(c,779,196,52,gear,r>.95?red:'#fff','Race')
  word(c,672,200,26,speed,'white','Digits');word(c,672,222,10,u,color)
  word(c,888,200,20,Math.round(d.rpm),'white','Digits');word(c,888,222,10,'RPM',color)
  word(c,779,236,10,'LST  •  '+(d.boost*d.spec.boost).toFixed(1)+' BAR',color)
 }else{
  dial(679,176,76,d.speed*3.6/320,speed,u,false)
  dial(879,176,76,r,Math.round(d.rpm),'RPM',true)
  word(c,779,168,38,gear,'white','Race')
  word(c,779,201,11,d.lineLock?'LOCK':'GT',color)
 }
 if(d.lights)word(c,779,119,11,'◉','#80ee7d')
 if(d.signal&&d.time%.7<.35)word(c,779+d.signal*52,118,18,d.signal>0?'▶':'◀','#9bff7a')
 if(!ford){c.save();c.translate(100,17);paddles(c,d);c.restore()}
 c.translate(779,307);c.rotate((d.steer+.15*d.slip*d.steer)*(d.roam?.98:.7));c.drawImage(wheel,-240.5,-240.5,481,481)
 if(kgg){box(c,-94,-20,178,44,6,'#05080b');word(c,-50,2,26,gear,'#fff','Race');word(c,20,2,20,speed,color,'Digits')}
 c.rotate(-(d.steer+.15*d.slip*d.steer)*(d.roam?.98:.7))
 if(d.settings.hands!==false)arms(c,0,0,214,(d.steer+.15*d.slip*d.steer)*(d.roam?.98:.7),d)
 c.restore()
}
