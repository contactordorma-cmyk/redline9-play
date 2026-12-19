import * as T from './lib/three.module.min.js'
import {covered,point,frame,X,Y,clamp,isCity,HALF,mix} from './drive.js?v=10'
export const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
export function painted(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d',{willReadFrequently:true}),w,h)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map
}
export function pine(ctx,w,h,seed){
 const r=rng(seed),lean=(r()-.5)*35
 ctx.fillStyle='#322822';ctx.beginPath();ctx.moveTo(w/2-8,h);ctx.lineTo(w/2+lean,10);ctx.lineTo(w/2+9,h);ctx.fill()
 ctx.lineCap='round'
 function twig(x,y,dx,dy,depth,c){
 const len=Math.hypot(dx,dy),x1=x+dx,y1=y+dy
 ctx.strokeStyle=c;ctx.lineWidth=depth*1.2+.8
 ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+dx*.54,y+dy*.85+len*.1,x1,y1);ctx.stroke()
 if(depth<=0){
 ctx.lineWidth=1.7
 ctx.beginPath()
 for(let i=0;i<7;i++){let k=r();ctx.moveTo(x+dx*k,y+dy*k);ctx.lineTo(x+dx*k+r()*10-5,y+dy*k-2-r()*8)}
 ctx.stroke();return
 }
 const amount=depth===2?12:5
 for(let j=0;j<amount;j++){
 const t=(j+r())/amount,side=(j%2?1:-1),reach=(1-t*.72)*(.55+r()*.45)*Math.min(len*.58,43)
 twig(x+t*dx,y+dy*(1.65*t-.65*t*t)+.19*len*t*(1-t),dx*.14+side*reach*.36,dy*.12+reach*(side*.7-.48),depth-1,c)
 }
 }
 for(let i=0;i<105;i++){
 const p=.87-i*.0082,y=18+p*(h-60),x=w/2+lean*(1-p),side=i%2?1:-1
 const l=(.075+p)*(.18+.82*r())*w*.52,k=r()
 const color=k<.25?'#17241f':k<.65?'#213428':k<.87?'#34492e':'#566039'
 twig(x,y,side*l,l*(.07+r()*.32)-10,2,color)
 }
}
export function palm(ctx,w,h){
 const r=rng(427)
 ctx.beginPath();ctx.moveTo(.53*w,h);ctx.quadraticCurveTo(.40*w,.62*h,w*.5,h*.245);ctx.strokeStyle='#553d2d';ctx.lineWidth=16;ctx.stroke()
 ctx.strokeStyle='#a48a65';ctx.lineWidth=3;ctx.setLineDash([5,3]);ctx.stroke();ctx.setLineDash([])
 for(let i=0;i<30;i++){
 const dx=(r()*.36+.11)*w*(i%2?1:-1),dy=(r()*.45-.195)*h,up=100+r()*200
 const x=t=>w*.5+t*dx,y=t=>h*.245+t*dy-up*1.8*t*(1-t)
 ctx.lineWidth=4;ctx.strokeStyle=['#566335','#384e27','#28351c','#778340'][i%4]
 ctx.beginPath()
 for(let j=0;j<=80;j++){let t=j/80;ctx.lineTo(x(t),y(t))}ctx.stroke()
 ctx.lineWidth=2.7;ctx.beginPath()
 for(let j=0;j<140;j++){
 const t=j/140,dx1=(r()-.35)*60
 ctx.moveTo(x(t),y(t));ctx.quadraticCurveTo(x(t)+dx1,y(t)+18,x(t)+dx1*1.4,y(t)+(18+r()*83)*Math.sin(Math.PI*t))
 }ctx.stroke()
 }
}
export function facade(ctx,w,h,k){
 const r=rng(314+k)
 const grad=ctx.createLinearGradient(0,0,0,h)
 grad.addColorStop(0,['#8aabb8','#ddded9','#6998ae','#77959f'][k]);grad.addColorStop(.75,['#264051','#8c8880','#294756','#243746'][k]);grad.addColorStop(1,'#192832');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h)
 for(let j=0;j<32;j++){
 const y=j*32
 for(let i=0;i<20;i++){
 let x=i*w/20
 ctx.fillStyle=r()<.14?'rgba(255,215,148,'+(.24+r()*.73)+')':'rgba(12,19,29,'+(r()*.27)+')'
 if(k===1&&r()<.83)ctx.fillStyle='#18303dbf'
 ctx.fillRect(x+2,y+3,24,k===1?21:27)
 ctx.fillStyle='#efedf11f';ctx.fillRect(x+1,y+3,1,27)
 ctx.fillStyle='#0f192945';ctx.fillRect(x,y,2,32)
 if((i%5===0&&k!==0)||k===3&&i%2===0){ctx.fillStyle=k===3?'#b8b4a9':'#ccd2d0';ctx.fillRect(x,y,4,32)}
 }
 ctx.fillStyle='#101a25a8';ctx.fillRect(0,y+28,w,4)
 ctx.fillStyle=k===1||k===2?'#bfbcb0':'#a6b9bc66';ctx.fillRect(0,y,w,k===2?5:2)
 if(j%8===0){ctx.fillStyle='#202732';ctx.fillRect(0,y,w,6)}
 }
}
export function sign(ctx,w,h,city){
 ctx.fillStyle=city?'#005d56':'#124a43';ctx.fillRect(0,0,w,h)
 ctx.strokeStyle='white';ctx.lineWidth=6;ctx.strokeRect(7,7,w-14,h-14)
 ctx.fillStyle='#ffcc47';ctx.fillRect(w-234,12,222,55);ctx.fillStyle='#081820';ctx.font="bold 34px Arial";ctx.fillText("ROUTE  91",w-211,52)
 ctx.fillStyle='white';ctx.font='bold 65px Arial';ctx.fillText(city?'BAY CITY':'ALPINE PASS',56,98)
 ctx.font='34px Arial';ctx.fillText(city?'Downtown   /   Marina':'Summit   /   Lake Road',58,153)
 ctx.font='bold 58px Arial';ctx.fillText('↑',99,226);ctx.fillText('↑',375,226);ctx.fillText('↑',638,226)
}
export function makeMaterials(tex){
 const std=o=>new T.MeshStandardMaterial(o),basic=o=>new T.MeshBasicMaterial(o)
 const decorate=map=>{map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8;return map}
 const m={
 road:std({color:0xd8d6d6,map:decorate(tex.road),roughness:.77}),
 rock:new T.MeshLambertMaterial({map:decorate(tex.rock),side:T.DoubleSide,vertexColors:true}),
 earth:new T.MeshLambertMaterial({map:decorate(tex.earth),side:T.DoubleSide,color:0xaba98c}),
 satin:std({color:0x878780,metalness:.44,roughness:.43}), dark:std({color:0x36383b}),stone:std({color:0x858584}),
 gold:std({color:0xffb02a}),white:std({color:0xfff9e4}),light:basic({color:0xfff1cb}),reflect:basic({color:0xff9933}),
 water:std({color:0x4991a0,metalness:.34,roughness:.33,side:T.DoubleSide}),stripe:basic({color:0x151820,transparent:true,opacity:.105,depthWrite:false}),
 }
 for(let k=0;k<4;k++)m['glass'+k]=std({map:decorate(painted(512,1024,(...a)=>facade(...a,k))),roughness:.31,metalness:.32})
 for(let k=0;k<Math.max(6,tex.foliage?.length||0);k++)m['leaf'+k]=basic({map:tex.foliage?.[k]||painted(512,1024,k===2?palm:(...a)=>pine(...a,681+k)),side:T.DoubleSide,alphaTest:.31,vertexColors:true})
 for(let k=0;k<2;k++){
 m['board'+k]=basic({map:painted(768,256,(...a)=>sign(...a,k)),side:T.DoubleSide})
 m['turn'+k]=basic({map:painted(128,156,(c,w,h)=>{c.fillStyle='#ffc82e';c.fillRect(0,0,w,h);c.fillStyle='#0c0d0f';c.beginPath();if(k){c.translate(w,0);c.scale(-1,1)}c.moveTo(8,3);c.lineTo(66,3);c.lineTo(124,78);c.lineTo(66,153);c.lineTo(8,153);c.lineTo(68,78);c.fill()}),side:T.DoubleSide})
 }
 return m
}
// Batch every road section by material to keep draw calls independent of the number of roadside details.
export class Batch{
 constructor(){this.layers={}}
 quad(id,a,b,c,d,u=1,v=1,x=0,y=0,shade=null){
 let m=this.layers[id]??={p:[],t:[],i:[],c:[]},n=m.p.length/3
 m.p.push(...a,...b,...c,...d);m.t.push(x,y,x+u,y,x+u,y+v,x,y+v);m.i.push(n,n+1,n+2,n,n+2,n+3)
 if(shade)for(let s of shade)m.c.push(s,s,s)
 }
 box(id,pos,w,h,l,angle=0,uv=[1,1]){
 const cs=Math.cos(angle),sn=Math.sin(angle)
 const q=(x,y,z)=>[pos[0]+cs*x+sn*z,pos[1]+y,pos[2]+cs*z-sn*x]
 const a=-w/2,b=w/2,c=-l/2,d=l/2
 const p=[q(a,0,d),q(b,0,d),q(b,h,d),q(a,h,d),q(b,0,c),q(a,0,c),q(a,h,c),q(b,h,c)]
 for(const [a,b,c,d] of [[0,1,2,3],[4,5,6,7],[1,4,7,2],[5,0,3,6],[3,2,7,6],[0,5,4,1]])this.quad(id,p[a],p[b],p[c],p[d],...uv)
 }
 bake(mats){
 const group=new T.Group()
 for(let [id,m] of Object.entries(this.layers)){
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(m.p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(m.t,2));geo.setIndex(m.i)
 if(m.c.length)geo.setAttribute('color',new T.Float32BufferAttribute(m.c,3))
 if(!mats[id].isMeshBasicMaterial)geo.computeVertexNormals()
 let mesh=new T.Mesh(geo,mats[id])
 mesh.receiveShadow=true;mesh.castShadow=/glass|leaf|board|satin|rock|dark/.test(id)
 group.add(mesh)
 }
 return group
 }
}
export const CHUNK=128
export function chunk(i,mats){
 const a=i*CHUNK,b=a+CHUNK,city=isCity(a),random=rng(i+67421),g=new Batch()
 function plane(id,p,w,h,ang=0,shade=null){
 const dx=Math.cos(ang)*w*.5,dz=-Math.sin(ang)*w*.5,f=(s,y)=>[p[0]+dx*s,p[1]+y,p[2]+dz*s]
 g.quad(id,f(-1,0),f(1,0),f(1,h),f(-1,h),1,1,0,0,shade)
 }
 function tree(s,l,h,k,H){
 if(covered(s))return
 const p=point(frame(s),l,h),f=.67+random()*.47
 // Leave enough room for the camera even at the edge of the shoulder.
 const w=Math.min(H*[.438,.74,.6,1.27,2.18,.52][k],1.93*(Math.abs(l)-(k===4?6.93:5.7)))
 const angle=(random()-.5)*.65
 plane('leaf'+k,p,w,H,angle,[f*.55,f*.5,f,f*1.2])
 plane('leaf'+k,p,w*.93,H,angle+Math.PI*.5,[f*.52,f*.46,f,f*1.2])
 }
 function strip(id,p,n,x1,x2,h,h2=h,rep=1,step=1,t=0){
 g.quad(id,point(p,x1,h),point(p,x2,h),point(n,x2,h2),point(n,x1,h2),rep,step,0,t)
 }
 function rail(id,p,n,x,w,h,H){
 const l=x-w/2,r=x+w/2
 strip(id,p,n,l,r,h+H)
 for(let side of [-1,1]){
 let u=side===1?p:n,v=side===1?n:p,t=x+side*w/2
 g.quad(id,point(u,t,h),point(v,t,h),point(v,t,h+H),point(u,t,h+H))
 }
 }
 for(let s=a;s<b;s+=2){
 const p=frame(s),n=frame(s+2)
 if(covered(s)){
  const a=frame(s+1)
  strip('dark',p,n,7.84,-7.84,6.76)
  if(!covered(s-2)||!covered(s+2))g.box('stone',point(a,0,6.72),16.25,1.5,2.4,a.yaw)
  for(const side of [-1,1]){
   const wall=(mat,x,h,H)=>{
    const u=side<0?p:n,v=side<0?n:p
    g.quad(mat,point(u,x*side,h),point(v,x*side,h),point(v,x*side,H),point(u,x*side,H))
   }
   wall('stone',6.83,-.23,6.81)
   wall('gold',6.806,1.83,2)
   wall('satin',6.801,5.36,5.66)
   if(!covered(s-2)||!covered(s+2))g.box('stone',point(a,side*7.44,-.2),1.45,7.42,1.95,a.yaw)
   if(s%8===0){
    g.box('light',point(a,side*4.69,6.29),.39,.16,1.99,a.yaw)
    g.box('dark',point(a,side*6.73,0),.14,6.32,.134,a.yaw)
   }
  }
 }
 strip('road',p,n,-6.85,6.85,0,0,1,.25,s*.125)
 for(let side of [-1,1]){
 let x=side*5.93
 strip(side<0?'gold':'white',p,n,x-.075,x+.075,.012)
 if((s%12+12)%12<4)strip('white',p,n,side*1.9-.078,side*1.9+.078,.014)
 if(s%8===0)g.box('reflect',point(p,side*6.16,.011),.115,.035,.16,p.yaw)
 if(city){
 rail('stone',p,n,side*6.69,.52,0,.77)
 rail('satin',p,n,side*6.69,.55,.74,.11)
 strip('stone',p,n,side<0?-13:6.85,side<0?-6.85:13,-.12)
 strip('water',p,n,side*6.85,side*195,-6,-6,5,.1)
 }else{
 for(let h of [.32,.54,.76])rail('satin',p,n,side*6.53,.135,h,.15)
 rail('white',p,n,side*6.53,.16,.89,.045)
 if(s%4===0)g.box('dark',point(p,side*6.58,-.2),.16,1,.16,p.yaw)
 if(s%16===0){g.box('white',point(p,side*6.52,.72),.105,.41,.12,p.yaw);g.box('reflect',point(p,side*6.52,.94),.114,.115,.13,p.yaw)}
 }
 }
 for(let marks of [-4.6,-3,-.81,.81,3,4.6])strip('stripe',p,n,marks-.21,marks+.21,.007)
 }
 if(!city){
 for(let side of [-1,1]){
 const rock=(s)=>clamp(.42+side*.66*Math.cos(s*.008-1)+.18*Math.sin(s*.022))
 function wall(s,k){
 let t=rock(s),w=[6.81,10,14,20,32,57,92][k]
 let r=Math.sin(s*.108+k*13.8)*Math.cos(s*.46-k*71)*.5+Math.cos(s*.225+k*11.4)*.37
 let y=([-.065,.32,2.25,10,18,30,41][k]+r*k*1.6)*t+[-.065,-.53,-2.8,-7,-17,-26,-36][k]*(1-t)
 const v=point(frame(s),side*(w+r*k*1.14),y)
 return {v,l:.64+r*.3+k*.033}
 }
 for(let s=a;s<b;s+=4){
 for(let k=0;k<6;k++){
 let w=wall(s,k),x=wall(s,k+1),y=wall(s+4,k+1),z=wall(s+4,k)
 let stone=k>=1&&k<5&&rock(s)>.41
 g.quad(stone?'rock':'earth',w.v,x.v,y.v,z.v,.42+k*.23,.27,k*.43,s*.0675,stone?[w.l,x.l,y.l,z.l]:null)
 }
 if(random()<.42+rock(s)*.31){
 const o=s+random()*4
 tree(o,side*(11+random()*5),-1.8,[0,1,5,3][Math.floor(random()*4)],8+random()*15)
 }
 tree(s,side*(10.4+random()),-.49,4,1.7+random()*2.4)
 for(let k=0;k<2;k++){
 let s1=s+random()*4,t=rock(s1),dist=14+random()*34
 if(random()<.62)tree(s1,side*dist,(dist-10)*(1.25*t-.57)-4,+(random()>.5),11+random()*14)
 }
 if(s%16===0&&frame(s+11).bend*side<-.004){
 const p=frame(s)
 g.box('dark',point(p,side*6.87,0),.09,1.95,.09,p.yaw)
 plane('turn'+(side>0?1:0),point(p,side*6.85,1.13),1,1.16,p.yaw-side*.35)
 }
 }
 }
 }else{
 for(let side of [-1,1]){
 for(let s=a;s<b;s+=32){
 let p=frame(s)
 if(side===1&&i%6<3||side===-1&&i%9===4){
 for(let t=0;t<3;t++){
 let w=20+random()*24,h=32+random()*93
 g.box('glass'+Math.floor(random()*4),point(p,side*(110+random()*60),-10),w,h,30,0,[1,h/90])
 }
 }else{
 const h=28+random()*111,w=20+random()*11,l=21+random()*9
 let x=side*(15+w*.5+random()*6),ang=p.yaw
 const mat='glass'+Math.floor(random()*4)
 g.box(mat,point(p,x,-8),w,h,l,ang,[1,h/81])
 g.box('stone',point(p,x,h-8),w+.35,1,l+.35,ang)
 g.box('dark',point(p,x,h-7),w*.52,4,l*.65,ang)
 if(random()>.53)g.box(mat,point(p,x,h-7),w*.8,h*.2,l*.78,ang,[1,h/460])
 g.box('glass'+Math.floor(random()*4),point(p,x+side*36,-9),w*1.28,64+random()*107,l,0,[1,1.6])
 }
 for(let n=0;n<2;n++)tree(s+n*16+5,side*(9+random()*1.5),-.3,2,10+random()*7)
 tree(s+14,side*10,-.45,3,7+random()*3)
 g.box('dark',point(p,side*7.07,.1),.15,8,.15,p.yaw)
 g.box('dark',point(p,side*5.69,8),3,.15,.22,p.yaw)
 g.box('light',point(p,side*4.6,7.94),.92,.08,.27,p.yaw)
 }
 }
 }
 if((i+18)%6===2&&!covered(a+87)){
 const p=frame(a+87)
 for(let side of [-1,1])g.box('satin',point(p,side*7.14,-1),.26,8.6,.26,p.yaw)
 g.box('satin',point(p,0,7.2),14.45,.34,.29,p.yaw)
 plane('board'+(+city),point(frame(a+86.68),0,5.54),8.75,2.8,p.yaw)
 }
 return g.bake(mats)
}
