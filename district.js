import {grid,blocks,props,nearby,elevation} from './island.js?v=8'
import {Batch} from './scenery.js?v=8'
import * as T from './lib/three.module.min.js'
import {fleet} from './fleet-spec.js?v=7'
import {tiles} from './traffic/tiles.js?v=7'
const {cos,sin,abs,PI,min,max,hypot,floor}=Math
export function island(m){
 const g=new Batch(),root=new T.Group()
 function rect(mat,x,n,w,h,y,u=w/10,v=h/10){
  for(let d=0;d<h;d+=5){
   const a=n+d,b=n+min(h,d+5)
   g.quad(mat,[x,elevation(a)+y,-a],[x+w,elevation(a)+y,-a],[x+w,elevation(b)+y,-b],[x,elevation(b)+y,-b],u,v*(b-a)/h,0,d*v/h)
  }
 }
 rect("earth",-660,-660,1320,1320,-.085,96,96)
 for(let k=0;k<grid.length;k++){
  const i=grid[k]
  for(let a of [-1,1]){
   rect("stone",i+(a<0?-13.25:8.2),-653,5.05,676,-.014)
   rect("white",i+(a<0?-8.42:8.19),-653,.22,676,.047)
   if(i<=0){
    rect("stone",-650,i+(a<0?-13.25:8.2),1300,5.05,-.015)
    rect("white",-650,i+(a<0?-8.42:8.19),1300,.22,.049)
   }
  }
 }
 for(const x of grid)for(const n of grid)if(n<=0){
  for(let s of [-1,1])for(let i=-7;i<8;i++){
   rect("white",x+i,n+s*11,.46,1.82,.058)
   rect("white",x+s*11,n+i,1.82,.46,.058)
  }
 }
 for(let n of grid){
  rect('road',-654,n-8.32,1308,16.64,.004)
  rect('road',n-8.32,-654,16.64,1308,.012)
  for(let a of [-1,1]){
   rect('white',n+8*a-.07,-650,.14,1300,.043)
   rect('white',-650,n+8*a-.07,1300,.14,.04)
   rect('gold',n+a*.15-.078,-650,.156,1300,.045)
   rect('gold',-650,n+a*.15-.078,1300,.156,.041)
   for(let j=-620;j<=620;j+=10){
    if(abs(j-Math.round(j/320)*320)<12)continue
    rect('white',n+a*4,j,.15,4,.044);rect('white',j,n+a*4,4,.15,.042)
   }
  }
  for(let x of grid){
   rect('road',x-8.25,n-8.25,16.5,16.5,.064)
   for(let s of [-1,1]){
    rect('white',x+(s===1?.28:-7.83),n+s*9,7.56,.31,.068)
    rect('white',x-s*9,n+(s===1?.28:-7.83),.31,7.56,.068)
   }
  }
 }
 for(let x of [-655,655]){
  g.box('stone',[0,elevation(x),-x],1310,.74,1)
  for(let j=-655;j<655;j+=5)g.box('stone',[x,elevation(j)-.4,-j],1,1.27,5.02)
 }
 g.quad('water',[-1200,-1.8,1200],[1200,-1.8,1200],[1200,-1.8,-1200],[-1200,-1.8,-1200])
 for(const p of blocks){
  let pos=[p.x,elevation(p.n)-.6,-p.n]
  g.box('glass'+p.style,pos,p.w,p.height,p.l,0,[p.w/32,p.height/67])
  g.box('stone',[p.x,p.height-.7,-p.n],p.w+.58,.7,p.l+.58)
  g.box('dark',[p.x,p.height,-p.n],p.w*.52,3,p.l*.6)
  g.box('satin',[p.x,4,-p.n],p.w+1,.29,p.l+1)
 }
 for(let p of props)if(p.kind==='lamp'){
  g.box('satin',[p.x,0,-p.n],.14,8,.14);g.box('light',[p.x,8,-p.n],1.66,.15,.44)
 }
 root.add(g.bake(m))
 const tr=new T.Object3D()
 for(let [kind,idx] of [['pine',0],['palm',2],['rock',-1]]){
  const batch=props.filter(p=>p.kind===kind),rock=idx<0
  const geom=rock?new T.DodecahedronGeometry(.55,0):new T.PlaneGeometry(1,1)
  let mat=rock?new T.MeshStandardMaterial({map:m.rock.map,roughness:.88}):m['leaf'+idx]
  if(rock){const uv=geom.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*3,uv.getY(i)*3)}
  else geom.setAttribute('color',new T.Float32BufferAttribute(new Array(12).fill(1),3))
  const inst=new T.InstancedMesh(geom,mat,batch.length*(rock?1:2))
  let i=0
  for(let p of batch){
   tr.position.set(p.x,elevation(p.n)+p.h*(rock?.14:.454),-p.n)
   tr.scale.set(p.h*(rock?1:idx?.54:.439),p.h,p.h)
   for(let k=0;k<(rock?1:2);k++){
    tr.rotation.y=p.x*1.7+k*PI/2;tr.updateMatrix();inst.setMatrixAt(i++,tr.matrix)
   }
  }
  inst.castShadow=true;inst.receiveShadow=rock;root.add(inst)
 }
 return root
}
const D=1320
let ground
function makeGround(view){
 const el=document.createElement('canvas');el.width=el.height=2640
 const c=el.getContext('2d',{willReadFrequently:true})
 c.fillStyle=c.createPattern(view.grass,'repeat');c.fillRect(0,0,2640,2640)
 c.fillStyle='#454d424f';c.fillRect(0,0,2640,2640)
 c.translate(D,D);c.scale(2,-2)
 c.fillStyle='#86878b'
 for(let n of grid){
  c.fillRect(n-13,-653,26,677)
  if(n<=0)c.fillRect(-653,n-13,1306,26)
 }
 c.save();c.scale(.12,.12);c.fillStyle=c.createPattern(view.asphalt,'repeat')
 for(const n of grid){c.fillRect(-5450,(n-8.36)/.12,10900,139.33);c.fillRect((n-8.36)/.12,-5450,139.33,10900)}c.restore()
 c.fillStyle='#f3f2ea'
 for(const x of grid)for(const n of grid)if(n<=0){
  for(let s of [-1,1])for(let i=-7;i<8;i++){
   c.fillRect(x+i,n+s*11,.53,1.9);c.fillRect(x+s*11,n+i,1.9,.53)
  }
 }
 for(let p of blocks){
  c.fillStyle='#08132865';c.beginPath();let x=p.x-p.w/2,n=p.n+p.l/2
  c.moveTo(x,n);c.lineTo(x+p.w,n);c.lineTo(x+p.w+p.height*.95,n-p.height*.63);c.lineTo(x+p.w+p.height*.95,n-p.height*.63-p.l);c.lineTo(x,n-p.l);c.fill()
 }
 return new Uint32Array(c.getImageData(0,0,2640,2640).data.buffer)
}
export function freeRender(view,d,reverse,shadow){
 const {w,h,c}=view,chase=d.cam===0&&!reverse,Y=h*(chase?.331:.39)+h*d.surge*.0012
 const angle=d.heading+(reverse?PI:0),sn=sin(angle),cs=cos(angle),arm=chase?7.15:0,eye=chase?3.08:1.32
 const cx=d.x-arm*sn,cn=d.n-arm*cs,fx=min(h*.94,w*.87)*(1-d.speed*.00145)
 const sky=view.skies[+d.city],sw=max(fx*5.3,w*2),sx=w/2-sw*((.665+angle/(2*PI))%1+1)%sw
 c.fillStyle='#8295a2';c.fillRect(0,0,w,h)
 for(let x=sx-sw;x<w;x+=sw)c.drawImage(sky,x,Y-sw*.25,sw,sw*.5)
 if(!ground)ground=makeGround(view)
 const ratio=min(1,Math.sqrt((view.mini?30000:[105000,195000,380000,700000,700000][d.settings.quality])/(w*h)))
 const W=max(2,w*ratio|0),H=max(2,(h-Y)*ratio|0)
 if(!view.buf||view.buf.width!==W||view.buf.height!==H){
  let b=view.buf=document.createElement('canvas');b.width=W;b.height=H
  view.bc=b.getContext('2d',{willReadFrequently:true});view.pixels=view.bc.createImageData(W,H)
  view.raw=new Uint32Array(view.pixels.data.buffer)
 }
 const pix=view.raw
 for(let row=0,k=0;row<H;row++){
  const z=eye*fx*ratio/(row+.55),delta=z/(fx*ratio)*2
  let u=D+(cx+sn*z)*2-cs*delta*W*.5,v=D-(cn+cs*z)*2-sn*delta*W*.5
  for(let col=0;col<W;col++,k++,u+=cs*delta,v+=sn*delta)pix[k]=(u<0||v<0||u>=2640||v>=2640)?0xff9f8052:ground[(v|0)*2640+(u|0)]
 }
 view.bc.putImageData(view.pixels,0,0);c.drawImage(view.buf,0,Y,w,h-Y)
 function project(x,n){
  let dx=x-cx,dn=n-cn,z=dx*sn+dn*cs,u=dx*cs-dn*sn,k=fx/max(z,.15)
  return {x:w*.5+u*k,y:Y+eye*k,k,z,u}
 }
 function line(x,n,b,e,t,col){
  let a=project(x,n),p=project(b,e)
  if(max(a.z,p.z)<.52||min(a.z,p.z)>180)return
  if(a.z<.5){let f=(.5-a.z)/(p.z-a.z);x+=(b-x)*f;n+=(e-n)*f}
  if(p.z<.5){let f=(.5-p.z)/(a.z-p.z);b+=(x-b)*f;e+=(n-e)*f}
  let i=x===b?t:0,j=i?0:t;c.fillStyle=col;c.beginPath()
  for(let q of [project(x-i,n-j),project(b-i,e-j),project(b+i,e+j),project(x+i,n+j)])c.lineTo(q.x,q.y)
  c.fill()
 }
 let ix=Math.round(cx/320)*320,iy=Math.round(cn/320)*320
 for(let k=0;k<2;k++){
  const center=k?iy:ix,along=k?cx:cn
  for(let t of [-320,0]){
   const origin=320*floor(along/320+.5)+t
   const paint=(u,a,b,r,col)=>k?line(a,center+u,b,center+u,r,col):line(center+u,a,center+u,b,r,col)
   for(let side of [-1,1]){
    paint(side*.14,origin+9,origin+311,.07,'#ffc457')
    paint(side*8,origin+8,origin+312,.08,'#f3f3ee')
    for(let j=12;j<310;j+=10)if(abs(origin+j-along)<160)paint(side*4,origin+j,origin+j+4,.086,'#fff')
   }
  }
 }
 let list=[]
 nearby(cx,cn,view.mini?95:view.quality<.7?167:252,p=>{
  let q=project(p.x,p.n)
  if(q.z>-(p.w||0)&&abs(q.u)<q.z*w/(2*fx)+(p.w||p.h*.38))list.push({p,q,z:q.z})
 })
 for(let car of d.traffic){
  if(d.total&&car===d.impact.car)continue
  let q=project(car.x,car.n)
  if(q.z>1.2&&q.z<268&&abs(q.u)<q.z*w/(2*fx)+3)list.push({car,q,z:q.z})
 }
 list.sort((a,b)=>b.z-a.z)
 for(let {p,q,car,z} of list){
  c.globalAlpha=min(1,max(0,(260-z)/112))
  if(car){
   let a=car.heading-angle+Math.atan2(q.u,z),front=cos(a)<0
   let deg=Math.asin(abs(sin(a)))*180/PI,j=[2,6,10,16,23,30,39,50,63,79,180].findIndex(i=>i>deg)
   const [x,y,b,e,dx,dy]=tiles[car.type][j+(front?22:chase?0:11)]
   c.save();c.translate(q.x,q.y);c.scale(q.k*(sin(a)>0?1:-1),q.k)
   shadow(0,0,1.4,.32)
   c.drawImage(view.cars[car.type],x,y,b,e,dx,dy,b/70.52,e/70.52)
   if(!front&&car.brake&&deg<19){c.fillStyle='#ff391f';for(let sign of [-1,1])c.fillRect(sign*.674-.16,-fleet[car.type][5]+.16,.32,.075)}
   c.restore()
  }else if(p.w){
   const dx=cx>p.x?1:-1,dn=cn>p.n?1:-1
   const face=(x,n,X,N)=>{
    const a=project(x,n),b=project(X,N),num=max(2,min(view.mini?6:21,Math.ceil(abs(a.x-b.x)/19)))
    if(a.z<.35&&b.z<.35)return
    const tex=view.towers[p.style]
    for(let j=0;j<num;j++){
     let i=j/num,k=(j+1)/num,u=project(x+(X-x)*i,n+(N-n)*i),v=project(x+(X-x)*k,n+(N-n)*k)
     if(v.z<.32||u.z<.32||min(u.x,v.x)>w||max(u.x,v.x)<0)continue
     let height=p.height*max(u.k,v.k),y=max(u.y,v.y)
     c.drawImage(tex,i*512,0,512/num,1024,min(u.x,v.x)-.5,y-height,abs(v.x-u.x)+1,height+1)
    }
   }
   if(abs(cx-p.x)>p.w/2)face(p.x+dx*p.w/2,p.n-p.l/2,p.x+dx*p.w/2,p.n+p.l/2)
   if(abs(cn-p.n)>p.l/2)face(p.x-p.w/2,p.n+dn*p.l/2,p.x+p.w/2,p.n+dn*p.l/2)
  }else if(z>1.5){
   let h=p.h*q.k
   if(p.kind==='lamp'){c.fillStyle='#4a5059';c.fillRect(q.x,q.y-h,.15*q.k,h);c.fillStyle='#fff0c3';c.fillRect(q.x-q.k,q.y-h,2*q.k,.14*q.k);continue}
   let img=p.kind==='rock'?view.rocks[0]:p.kind==='pine'?view.trees[0]:view.palm
   const w=h*img.width/img.height;c.drawImage(img,q.x-w/2,q.y-h*.96,w,h)
  }
 }
 c.globalAlpha=1
}
export function nav(c,d,x,y,r,big=false){
 c.save();c.translate(x,y);c.beginPath();c.arc(0,0,r,0,2*PI);c.fillStyle='#08101bda';c.fill();c.clip()
 let k=r/(big?1000:135)
 c.scale(k,-k);c.rotate(big?0:d.heading)
 if(!big)c.translate(-d.x,-d.n)
 c.fillStyle='#495d555f';c.fillRect(-655,-655,1310,1310)
 c.fillStyle='#3b556e';c.fillRect(-655,-655,1310,660)
 c.fillStyle='#d9e5ef'
 for(let i of grid){c.fillRect(i-6,-647,12,1294);c.fillRect(-647,i-6,1294,12)}
 c.fillStyle='#ffd686'
 for(let a of d.traffic){c.beginPath();c.arc(a.x,a.n,2/k,0,7);c.fill()}
 c.translate(d.x,d.n);c.rotate(-d.heading);c.scale(1/k,1/k);c.beginPath();c.moveTo(0,11);c.lineTo(7,-8);c.lineTo(0,-5);c.lineTo(-7,-8);c.closePath();c.fillStyle='#ff442a';c.fill();c.strokeStyle='white';c.lineWidth=1.6;c.stroke();c.restore()
 if(big){c.fillStyle='white';c.textAlign='center';c.font='19px Barlow';c.fillText('SUMMIT RIDGE',x,y-r*.8);c.fillText('MARINA',x,y+r*.84)}
}
