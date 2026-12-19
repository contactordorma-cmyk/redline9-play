// Redline Nine — premium performance-shop garage environment.
// Self-contained: every texture and model below is procedural (canvas + three.js geometry).
// buildGarage(renderer,{quality}) returns the scene the customization car sits in; CameraRig
// is the cinematic inspection camera (free orbit, zoom, pan, eased preset transitions).
// Conventions: metres, car at the origin with its nose toward -Z, floor at y=0.
import * as T from './lib/three.module.min.js'
import {mergeGeometries} from './lib/BufferGeometryUtils.js'

const RX=11,RZ=9.5,RH=6.4            // half width (x), half depth (z), ceiling deck height
const BAY_X=3.7,BAY_Z=4.45           // epoxy display bay (half sizes) – kept clear of props
const TT_H=.02                       // turntable top height (car sits at y = TT_H)
const LIFT2=[-7.3,-3.3],LIFT4=[7.3,-1.3] // two-post (left bay) and four-post (right bay) lift centres
const TAU=Math.PI*2
export const GARAGE_BOUNDS={min:[-RX+.45,.1,-RZ+.45],max:[RX-.45,4.55,RZ-.45]}
let ANISO=4,LAST=null

// ------------------------------------------------------------------ small utils
function rng(seed){return()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const lerp=(a,b,t)=>a+(b-a)*t
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function tex(c,{srgb=true,rep=false,aniso=ANISO,rx=1,ry=1}={}){
 const t=new T.CanvasTexture(c);t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace
 if(rep){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry)}
 t.anisotropy=aniso;t.needsUpdate=true;return t
}
// Smooth value-noise layer: random low-res grid, upscaled with a blur, blended over g.
function cloud(g,w,h,cell,alpha,r,mode='overlay',blur=.6){
 const cw=Math.max(2,Math.ceil(w/cell)+3),ch=Math.max(2,Math.ceil(h/cell)+3),c=canvas(cw,ch),x=c.getContext('2d'),id=x.createImageData(cw,ch)
 for(let i=0;i<id.data.length;i+=4){const v=r()*255|0;id.data[i]=id.data[i+1]=id.data[i+2]=v;id.data[i+3]=255}
 x.putImageData(id,0,0)
 g.save();g.setTransform(1,0,0,1,0,0);g.globalAlpha=alpha;g.globalCompositeOperation=mode;g.imageSmoothingEnabled=true
 if(blur)g.filter=`blur(${Math.round(cell*blur)}px)`
 g.drawImage(c,-cell*1.5,-cell*1.5,cw*cell,ch*cell);g.restore()
}
// Height canvas (gray) -> tangent-space normal map canvas (OpenGL convention, tiling aware).
function normalFrom(src,strength,wrap=true){
 const w=src.width,h=src.height,s=src.getContext('2d').getImageData(0,0,w,h).data,c=canvas(w,h),g=c.getContext('2d'),o=g.createImageData(w,h),d=o.data
 for(let y=0;y<h;y++){
  const ya=(wrap?(y-1+h)%h:Math.max(0,y-1))*w,yb=y*w,yc=(wrap?(y+1)%h:Math.min(h-1,y+1))*w
  for(let x=0;x<w;x++){
   const xl=wrap?(x-1+w)%w:Math.max(0,x-1),xr=wrap?(x+1)%w:Math.min(w-1,x+1)
   const dx=(s[(yb+xr)*4]-s[(yb+xl)*4])/255*strength,dy=(s[(yc+x)*4]-s[(ya+x)*4])/255*strength
   const l=1/Math.hypot(dx,dy,1),i=(yb+x)*4
   d[i]=(-dx*l*.5+.5)*255;d[i+1]=(dy*l*.5+.5)*255;d[i+2]=(l*.5+.5)*255;d[i+3]=255
  }
 }
 g.putImageData(o,0,0);return c
}
const FONTS=[['R9Race','headline.ttf'],['R9Digits','condensed.ttf'],['R9Barlow','barlow.ttf']]
let fontsP=null
function loadFonts(){
 if(fontsP)return fontsP
 if(typeof FontFace==='undefined')return fontsP=Promise.resolve(false)
 fontsP=Promise.all(FONTS.map(([n,f])=>new FontFace(n,`url(${new URL('./lib/'+f,import.meta.url)})`).load().then(x=>{document.fonts.add(x);return true}).catch(()=>false))).then(a=>a.some(Boolean))
 return fontsP
}
const RACE='"R9Race","Barlow Condensed","Arial Narrow",Impact,sans-serif',DIG='"R9Digits","Barlow Condensed","Arial Narrow",sans-serif',BODY='"R9Barlow",Barlow,Arial,sans-serif'

// ------------------------------------------------------------------ geometry helpers
const _e=new T.Euler(),_q=new T.Quaternion(),_s=new T.Vector3(),_p=new T.Vector3()
function M(x=0,y=0,z=0,ry=0,rx=0,rz=0,sx=1,sy=sx,sz=sx){_e.set(rx,ry,rz,'YXZ');return new T.Matrix4().compose(_p.set(x,y,z),_q.setFromEuler(_e),_s.set(sx,sy,sz))}
const mul=(...m)=>m.reduce((a,b)=>a.clone().multiply(b))
// Box with UVs in metres so tiled textures keep a constant scale after merging.
function BX(w,h,d){
 const g=new T.BoxGeometry(w,h,d),uv=g.attributes.uv
 for(let i=0;i<24;i++){const f=i>>2,[a,b]=f<2?[d,h]:f<4?[w,d]:[w,h];uv.setXY(i,uv.getX(i)*a,uv.getY(i)*b)}
 return g
}
function PLR(w,h,k=2.5){const g=new T.PlaneGeometry(w,h),uv=g.attributes.uv;for(let i=0;i<uv.count;i++){const x=uv.getX(i),y=uv.getY(i);uv.setXY(i,y*h*k,x*w*k)}return g}
function PL(w,h,u=[0,0,w,h]){const g=new T.PlaneGeometry(w,h),uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,lerp(u[0],u[2],uv.getX(i)),lerp(u[1],u[3],uv.getY(i)));return g}
const CY=(rt,rb,h,s=16,open=false)=>new T.CylinderGeometry(rt,rb,h,s,1,open)
const SP=(r,ws=16,hs=10,t0=0,tl=Math.PI)=>new T.SphereGeometry(r,ws,hs,0,TAU,t0,tl)
const TO=(r,t,rs=8,ts=32,arc=TAU)=>new T.TorusGeometry(r,t,rs,ts,arc)
const LA=(pts,s=32)=>new T.LatheGeometry(pts.map(p=>new T.Vector2(p[0],p[1])),s)
const TU=(pts,r,seg=32,rs=8)=>new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),seg,r,rs,false)
function EX(shape,depth,bevel=0,seg=12){return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel*.8,bevelSegments:bevel>0?2:0,curveSegments:seg})}
function rrect(w,h,r){const s=new T.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s}
// Rounded box (bevelled extrusion) centred at the origin.
function RB(w,h,d,r=.012,seg=3){const b=Math.min(r,d*.3),g=EX(rrect(w-2*b*.8,h-2*b*.8,Math.min(r,w*.2,h*.2)),Math.max(.001,d-2*b),b,seg);g.translate(0,0,-(d-2*b)/2);return g}

// Collects transformed geometry per material key, merged into one mesh per key (few draw calls).
class Kit{
 constructor(){this.parts=new Map()}
 add(key,geo,P,L){
  let g=geo.index?geo.toNonIndexed():geo.clone()
  const m=P?P.clone():new T.Matrix4();if(L)m.multiply(L)
  g.applyMatrix4(m)
  for(const n of Object.keys(g.attributes))if(n!=='position'&&n!=='normal'&&n!=='uv')g.deleteAttribute(n)
  if(!g.attributes.normal)g.computeVertexNormals()
  if(!g.attributes.uv)g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2))
  if(m.determinant()<0){const a=g.attributes;for(const n of ['position','normal','uv']){const at=a[n],s=at.itemSize;for(let i=0;i<at.count;i+=3)for(let c=0;c<s;c++){const t=at.array[(i+1)*s+c];at.array[(i+1)*s+c]=at.array[(i+2)*s+c];at.array[(i+2)*s+c]=t}}}
  g.morphAttributes={}
  if(!this.parts.has(key))this.parts.set(key,[])
  this.parts.get(key).push(g);return this
 }
 build(mats,parent,{cast=new Set(),receive=true}={}){
  const out={}
  for(const [key,list] of this.parts){
   const mat=mats[key];if(!mat){console.warn('garage: no material',key);continue}
   const g=mergeGeometries(list,false);list.forEach(x=>x.dispose())
   g.computeBoundingSphere();g.computeBoundingBox()
   const mesh=new T.Mesh(g,mat);mesh.name='g_'+key;mesh.matrixAutoUpdate=false
   mesh.castShadow=cast.has(key);mesh.receiveShadow=receive&&!mat.isMeshBasicMaterial
   if(mat.transparent)mesh.renderOrder=2
   parent.add(mesh);out[key]=mesh
  }
  this.parts.clear();return out
 }
}

// ------------------------------------------------------------------ procedural textures
function texWallPanel(){ // 1 m tile: insulated metal panel, shallow ribs every 0.25 m + panel joint
 const c=canvas(256,256),g=c.getContext('2d');g.fillStyle='#808080';g.fillRect(0,0,256,256)
 for(let i=0;i<4;i++){const x=i*64;const gr=g.createLinearGradient(x+22,0,x+42,0);gr.addColorStop(0,'#808080');gr.addColorStop(.25,'#a4a4a4');gr.addColorStop(.75,'#a4a4a4');gr.addColorStop(1,'#808080');g.fillStyle=gr;g.fillRect(x+22,0,20,256)}
 g.fillStyle='#3a3a3a';g.fillRect(0,0,3,256);return normalFrom(c,2.2)
}
function texDoor(){ // 0.4 m tile (u): four 0.1 m slats with seams; returns colour + normal
 const c=canvas(256,16),g=c.getContext('2d'),h=canvas(256,16),x=h.getContext('2d')
 for(let i=0;i<4;i++){const u=i*64,gr=g.createLinearGradient(u,0,u+64,0);gr.addColorStop(0,'#7d8084');gr.addColorStop(.12,'#d2d5d8');gr.addColorStop(.5,'#c3c6ca');gr.addColorStop(.9,'#a9acb0');gr.addColorStop(1,'#55585c');g.fillStyle=gr;g.fillRect(u,0,64,16)
  const hg=x.createLinearGradient(u,0,u+64,0);hg.addColorStop(0,'#202020');hg.addColorStop(.1,'#a0a0a0');hg.addColorStop(.5,'#c8c8c8');hg.addColorStop(.92,'#a0a0a0');hg.addColorStop(1,'#303030');x.fillStyle=hg;x.fillRect(u,0,64,16)}
 return {map:c,n:normalFrom(h,2.5)}
}
function texFlute(){ // 0.5 m tile: vertical rounded flutes (10)
 const c=canvas(256,64),g=c.getContext('2d')
 for(let x=0;x<256;x++){const f=(x%25.6)/25.6,v=Math.sqrt(Math.max(0,1-(2*f-1)**2));g.fillStyle=`rgb(${v*200|0},${v*200|0},${v*200|0})`;g.fillRect(x,0,1,64)}
 return normalFrom(c,3)
}
function texSlat(){ // 0.762 m tile: slatwall grooves every 76 mm (color + height)
 const col=canvas(64,512),g=col.getContext('2d'),hc=canvas(64,512),h=hc.getContext('2d')
 g.fillStyle='#d9dadc';g.fillRect(0,0,64,512);h.fillStyle='#909090';h.fillRect(0,0,64,512)
 for(let i=0;i<10;i++){const y=i*51.2;g.fillStyle='#202224';g.fillRect(0,y,64,9);g.fillStyle='#f2f3f4';g.fillRect(0,y+9,64,2);h.fillStyle='#202020';h.fillRect(0,y,64,9);h.fillStyle='#c0c0c0';h.fillRect(0,y+9,64,3)}
 return {map:col,n:normalFrom(hc,3)}
}
function texDiamond(){ // 0.2 m tile tread plate
 const c=canvas(128,128),g=c.getContext('2d');g.fillStyle='#606060';g.fillRect(0,0,128,128)
 const lug=(x,y,a)=>{g.save();g.translate(x,y);g.rotate(a);const gr=g.createLinearGradient(0,-4,0,4);gr.addColorStop(0,'#909090');gr.addColorStop(.5,'#e0e0e0');gr.addColorStop(1,'#909090');g.fillStyle=gr;g.beginPath();g.ellipse(0,0,13,3.4,0,0,TAU);g.fill();g.restore()}
 for(let y=0;y<2;y++)for(let x=0;x<2;x++){lug(x*64+16,y*64+16,.78);lug(x*64+48,y*64+48,-.78)}
 return normalFrom(c,2.5)
}
function texWood(r){ // 1 m tile butcher block, strips along u
 const c=canvas(512,512),g=c.getContext('2d')
 for(let i=0;i<26;i++){const y=i*20,t=r();g.fillStyle=`hsl(${28+t*8},${42+t*14}%,${38+t*16}%)`;g.fillRect(0,y,512,20)
  g.globalAlpha=.18;for(let k=0;k<6;k++){g.strokeStyle=r()<.5?'#3a2412':'#d9a066';g.lineWidth=.6+r();g.beginPath();const yy=y+2+r()*16;g.moveTo(0,yy);for(let x=0;x<=512;x+=32)g.lineTo(x,yy+Math.sin(x*.02+k)*1.2);g.stroke()}g.globalAlpha=1
  g.fillStyle='rgba(30,18,8,.35)';g.fillRect(0,y,512,1)}
 return c
}
function texCarbon(){ // 2x2 twill, 1 tile = 4 tows
 const c=canvas(128,128),g=c.getContext('2d');g.fillStyle='#0b0c0d';g.fillRect(0,0,128,128)
 for(let y=0;y<4;y++)for(let x=0;x<4;x++){const hor=((x+y)>>1)%2===0,gx=x*32,gy=y*32,gr=hor?g.createLinearGradient(gx,gy,gx,gy+32):g.createLinearGradient(gx,gy,gx+32,gy);gr.addColorStop(0,'#101112');gr.addColorStop(.5,'#3a3d42');gr.addColorStop(1,'#101112');g.fillStyle=gr;g.fillRect(gx+1,gy+1,30,30)}
 return c
}
function texTitanium(){ // heat-blued titanium along v
 const c=canvas(8,256),g=c.getContext('2d'),gr=g.createLinearGradient(0,256,0,0)
 ;[[0,'#b9b4ab'],[.25,'#c9b58a'],[.42,'#c08a44'],[.55,'#7d4a8c'],[.68,'#3e57a8'],[.82,'#6c8fc2'],[1,'#c9c4bb']].forEach(([s,c])=>gr.addColorStop(s,c))
 g.fillStyle=gr;g.fillRect(0,0,8,256);return c
}
function texRotor(r){ // brake disc face (cylinder cap UVs are planar)
 const c=canvas(512,512),g=c.getContext('2d');g.fillStyle='#8d9196';g.fillRect(0,0,512,512)
 for(let i=0;i<120;i++){g.strokeStyle=`rgba(${r()<.5?60:200},${r()<.5?60:200},${r()<.5?60:200},.08)`;g.lineWidth=1+r()*2;g.beginPath();g.arc(256,256,100+r()*156,0,TAU);g.stroke()}
 g.fillStyle='#3d4044';g.beginPath();g.arc(256,256,118,0,TAU);g.fill()
 for(let k=0;k<24;k++){const a=k/24*TAU;for(let j=0;j<3;j++){const rr=150+j*30,aa=a+j*.09;g.fillStyle='#141516';g.beginPath();g.arc(256+Math.cos(aa)*rr,256+Math.sin(aa)*rr,5,0,TAU);g.fill()}
  g.strokeStyle='#26282b';g.lineWidth=4;g.beginPath();g.arc(256,256,215,a+.12,a+.32);g.stroke()}
 return c
}
function texCardboard(r){
 const c=canvas(256,256),g=c.getContext('2d');g.fillStyle='#a77d4f';g.fillRect(0,0,256,256);cloud(g,256,256,16,.25,r)
 g.fillStyle='#16171a';g.font=`700 30px ${RACE}`;g.textAlign='center';g.fillText('REDLINE NINE',128,112);g.font=`600 15px ${BODY}`;g.fillText('PERFORMANCE PARTS',128,138)
 g.fillStyle='#c8141c';g.fillRect(60,150,136,5);return c
}
function texFins(){const c=canvas(64,64),g=c.getContext('2d');g.fillStyle='#2a2c2f';g.fillRect(0,0,64,64);for(let x=0;x<64;x+=4){g.fillStyle='#b4b8bc';g.fillRect(x,0,2,64)}return c}
function texDuct(){ // spiral seam on round duct (cylinder side uv)
 const c=canvas(64,256),g=c.getContext('2d');g.fillStyle='#808080';g.fillRect(0,0,64,256);g.strokeStyle='#d8d8d8';g.lineWidth=5
 for(let i=-2;i<10;i++){g.beginPath();g.moveTo(0,i*32);g.lineTo(64,i*32+32);g.stroke()}return normalFrom(c,2)
}
function texTyre(r){ // around (u) x profile (v). Profile rows follow LatheGeometry point indices (15 pts).
 const W=1024,H=512,col=canvas(W,H),g=col.getContext('2d'),hc=canvas(W,H),h=hc.getContext('2d')
 g.fillStyle='#1a1a1b';g.fillRect(0,0,W,H);h.fillStyle='#808080';h.fillRect(0,0,W,H)
 const row=i=>H-i/14*H // v=i/14 -> canvas y (flipY)
 // tread: grooves + sipes between profile points 5..8
 const t0=row(8),t1=row(5)
 for(const f of [.22,.5,.78]){const y=lerp(t0,t1,f);h.fillStyle='#202020';h.fillRect(0,y-5,W,10);g.fillStyle='#0f0f10';g.fillRect(0,y-5,W,10)}
 for(let x=0;x<W;x+=21){h.strokeStyle='#3a3a3a';h.lineWidth=3;h.beginPath();h.moveTo(x,t0);h.lineTo(x+9,lerp(t0,t1,.18));h.moveTo(x+4,lerp(t0,t1,.84));h.lineTo(x+12,t1);h.stroke()}
 // sidewall lettering (both sidewalls), raised and slightly lighter
 for(const [a,b,flip] of [[2,3,false],[11,12,true]]){
  const y=(row(a)+row(b))/2
  for(const [x0,txt] of [[60,'REDLINE NINE'],[560,'R-SPEC 285/30 ZR19']]){
   for(const [ctx2,fill] of [[g,'#4a4b4e'],[h,'#d0d0d0']]){ctx2.save();ctx2.translate(x0,y);if(flip)ctx2.scale(1,-1);ctx2.fillStyle=fill;ctx2.font=`700 40px ${RACE}`;ctx2.textBaseline='middle';ctx2.fillText(txt,0,2);ctx2.restore()}
  }
 }
 return {map:col,n:normalFrom(hc,2.4)}
}
function texDusk(r){ // exterior seen through windows at dusk
 const c=canvas(1024,256),g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,256)
 gr.addColorStop(0,'#0a1630');gr.addColorStop(.45,'#28406e');gr.addColorStop(.7,'#7b6a86');gr.addColorStop(.86,'#d88a4f');gr.addColorStop(1,'#2a2422');g.fillStyle=gr;g.fillRect(0,0,1024,256)
 g.fillStyle='#0d0f15';let x=0;while(x<1024){const w=30+r()*90,hh=40+r()*110;g.fillRect(x,256-hh,w,hh);for(let k=0;k<w*hh/180;k++)if(r()<.35){g.fillStyle=r()<.7?'#f3c47a':'#cfe3ff';g.fillRect(x+3+r()*(w-8),256-hh+4+r()*(hh-10),2,2);g.fillStyle='#0d0f15'}x+=w+4+r()*12}
 for(let i=0;i<14;i++){const gx=r()*1024,gy=200+r()*40,rg=g.createRadialGradient(gx,gy,0,gx,gy,16);rg.addColorStop(0,'rgba(255,200,130,.9)');rg.addColorStop(1,'rgba(255,200,130,0)');g.fillStyle=rg;g.fillRect(gx-16,gy-16,32,32)}
 return c
}
function texSoftbox(){const c=canvas(128,128),g=c.getContext('2d'),gr=g.createRadialGradient(64,64,8,64,64,92);gr.addColorStop(0,'#ffffff');gr.addColorStop(.7,'#e9edf2');gr.addColorStop(1,'#9ea6b0');g.fillStyle=gr;g.fillRect(0,0,128,128);return c}
function texScallop(){ // wall-washer light pool (top = source)
 const c=canvas(128,256),g=c.getContext('2d'),d=g.createImageData(128,256)
 for(let y=0;y<256;y++)for(let x=0;x<128;x++){const v=y/256,u=(x-64)/64,spread=.12+v*.95,core=Math.exp(-(u*u)/(spread*spread)*1.6),fall=Math.pow(1-v,1.6)*Math.min(1,v*14),a=Math.max(0,core*fall),i=(y*128+x)*4;d.data[i]=d.data[i+1]=d.data[i+2]=Math.min(255,a*255);d.data[i+3]=255}
 g.putImageData(d,0,0);return c
}
function texRadial(inner,outer,size=256,pow=1.6){ // ring/blob falloff (centre at middle)
 const c=canvas(size,size),g=c.getContext('2d'),d=g.createImageData(size,size)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const r=Math.hypot(x-size/2+.5,y-size/2+.5)/(size/2),t=r<inner?1:Math.max(0,1-(r-inner)/(outer-inner)),v=Math.pow(t,pow)*255,i=(y*size+x)*4;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255}
 g.putImageData(d,0,0);return c
}
function texContact(){ // soft contact shadow for a car-shaped footprint (alpha in green)
 const c=canvas(256,256),g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,256,256)
 g.filter='blur(18px)';g.fillStyle='rgba(255,255,255,.75)';g.fillRect(48,34,160,188);g.filter='blur(7px)';g.fillStyle='rgba(255,255,255,.55)';g.fillRect(62,42,132,172)
 g.filter='blur(5px)';g.fillStyle='rgba(255,255,255,.9)';for(const [x,y] of [[66,62],[190,62],[66,194],[190,194]]){g.beginPath();g.ellipse(x,y,12,20,0,0,TAU);g.fill()}
 return c
}
function texTurntable(r){ // concentric brushed dark metal + segment seams (planar cap UVs)
 const S=1024,c=canvas(S,S),g=c.getContext('2d'),rc=canvas(S/2,S/2),rg=rc.getContext('2d')
 g.fillStyle='#24272b';g.fillRect(0,0,S,S);rg.fillStyle='rgb(0,70,0)';rg.fillRect(0,0,S/2,S/2)
 g.fillStyle='#2c2f33';g.fillRect(0,0,S,S);for(let i=0;i<700;i++){const rr=r()*S*.5,a=r()*.4;g.strokeStyle=r()<.5?`rgba(0,0,0,${a*.07})`:`rgba(150,160,170,${a*.045})`;g.lineWidth=1;g.beginPath();g.arc(S/2,S/2,rr,0,TAU);g.stroke()
  rg.strokeStyle=`rgba(0,${50+r()*40|0},0,.35)`;rg.beginPath();rg.arc(S/4,S/4,rr/2,0,TAU);rg.stroke()}
 g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=1.5;for(let k=0;k<12;k++){const a=k/12*TAU;g.beginPath();g.moveTo(S/2+Math.cos(a)*S*.16,S/2+Math.sin(a)*S*.16);g.lineTo(S/2+Math.cos(a)*S*.5,S/2+Math.sin(a)*S*.5);g.stroke()}
 for(const rr of [.16,.33]){g.beginPath();g.arc(S/2,S/2,S*rr,0,TAU);g.stroke()}
 g.strokeStyle='rgba(200,30,36,.7)';g.lineWidth=2.5;g.beginPath();g.arc(S/2,S/2,S*.488,0,TAU);g.stroke()
 return {map:c,rough:rc}
}

// Labels atlas (MeshStandard, alphaTest cut-outs). Cells in pixels [x,y,w,h] of a 1024² canvas.
const LBL={bay1:[0,0,256,128],bay2:[256,0,256,128],fire:[512,0,128,128],caution:[640,0,256,128],volt:[896,0,128,128],
 r9:[0,128,256,96],lift:[256,128,128,256],eyes:[384,128,128,128],air:[512,128,256,64],gauge:[768,128,128,128],cap:[896,128,128,128],
 chest:[0,224,256,64],wordmark:[0,288,512,96],poster1:[512,256,256,384],poster2:[768,256,256,384],staff:[0,384,256,96],speedo:[256,384,128,128],
 nosmoke:[384,384,128,128],floorlogo:[0,640,512,256],n01:[512,640,256,128],n02:[768,640,256,128]}
function drawLabels(c){
 const g=c.getContext('2d');g.clearRect(0,0,1024,1024)
 const box=(k,bg,fg,txt,font,sub)=>{const [x,y,w,h]=LBL[k];g.fillStyle=bg;g.fillRect(x+2,y+2,w-4,h-4);g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';g.font=font;g.fillText(txt,x+w/2,y+h/2-(sub?12:0));if(sub){g.font=`600 18px ${BODY}`;g.fillText(sub,x+w/2,y+h/2+30)}}
 box('bay1','#111214','#f2b31b','BAY 01',`italic 800 72px ${RACE}`)
 box('bay2','#111214','#f2b31b','BAY 02',`italic 800 72px ${RACE}`)
 {const [x,y,w,h]=LBL.fire;g.fillStyle='#c4161c';g.fillRect(x+2,y+2,w-4,h-4);g.fillStyle='#fff';g.font=`800 18px ${BODY}`;g.textAlign='center';g.fillText('FIRE',x+w/2,y+h-38);g.fillText('EXTINGUISHER',x+w/2,y+h-16);g.fillRect(x+54,y+18,20,46);g.fillRect(x+48,y+16,20,8)}
 {const [x,y,w,h]=LBL.caution;g.fillStyle='#f2b31b';g.fillRect(x+2,y+2,w-4,h-4);g.fillStyle='#111';for(let i=-4;i<20;i++){g.beginPath();g.moveTo(x+i*22,y+2);g.lineTo(x+i*22+12,y+2);g.lineTo(x+i*22-10,y+26);g.lineTo(x+i*22-22,y+26);g.fill()}
  g.fillRect(x+2,y+30,w-4,h-32);g.fillStyle='#f2b31b';g.font=`800 26px ${BODY}`;g.textAlign='center';g.fillText('CAUTION',x+w/2,y+62);g.font=`600 17px ${BODY}`;g.fillText('LIFT IN OPERATION',x+w/2,y+96)}
 {const [x,y,w,h]=LBL.volt;g.fillStyle='#f5f5f2';g.fillRect(x+2,y+2,w-4,h-4);g.fillStyle='#f2b31b';g.strokeStyle='#111';g.lineWidth=5;g.beginPath();g.moveTo(x+64,y+14);g.lineTo(x+114,y+104);g.lineTo(x+14,y+104);g.closePath();g.fill();g.stroke();g.fillStyle='#111';g.beginPath();g.moveTo(x+70,y+40);g.lineTo(x+54,y+72);g.lineTo(x+66,y+72);g.lineTo(x+58,y+96);g.lineTo(x+78,y+62);g.lineTo(x+66,y+62);g.closePath();g.fill()}
 {const [x,y,w,h]=LBL.r9;g.fillStyle='#c4161c';g.fillRect(x+2,y+2,w-4,h-4);g.fillStyle='#fff';g.font=`italic 800 58px ${RACE}`;g.textAlign='center';g.textBaseline='middle';g.fillText('R9',x+70,y+h/2+2);g.font=`italic 700 22px ${RACE}`;g.textAlign='left';g.fillText('REDLINE',x+112,y+36);g.fillText('NINE',x+112,y+62)}
 {const [x,y,w,h]=LBL.lift;g.save();g.translate(x+w/2,y+h/2);g.rotate(-Math.PI/2);g.fillStyle='#e7e9ec';g.font=`italic 800 44px ${RACE}`;g.textAlign='center';g.textBaseline='middle';g.fillText('R9 LIFT',0,-24);g.fillStyle='#c4161c';g.font=`700 30px ${DIG}`;g.fillText('4.5 T CAPACITY',0,24);g.restore()}
 {const [x,y,w,h]=LBL.eyes;g.fillStyle='#1d5fb4';g.beginPath();g.arc(x+64,y+56,46,0,TAU);g.fill();g.fillStyle='#fff';g.beginPath();g.ellipse(x+46,y+56,15,10,0,0,TAU);g.ellipse(x+82,y+56,15,10,0,0,TAU);g.fill();g.fillStyle='#1d5fb4';g.fillRect(x+60,y+52,8,6);g.fillStyle='#f5f5f2';g.fillRect(x+4,y+104,120,22);g.fillStyle='#1d5fb4';g.font=`700 13px ${BODY}`;g.textAlign='center';g.fillText('EYE PROTECTION',x+64,y+116)}
 box('air','#1d5fb4','#fff','COMPRESSED AIR',`800 30px ${BODY}`)
 {const [x,y]=LBL.gauge;g.fillStyle='#f4f4f0';g.beginPath();g.arc(x+64,y+64,60,0,TAU);g.fill();g.strokeStyle='#111';g.lineWidth=2;for(let i=0;i<=10;i++){const a=Math.PI*.75+i/10*Math.PI*1.5;g.beginPath();g.moveTo(x+64+Math.cos(a)*44,y+64+Math.sin(a)*44);g.lineTo(x+64+Math.cos(a)*54,y+64+Math.sin(a)*54);g.stroke()}g.strokeStyle='#c4161c';g.lineWidth=4;g.beginPath();g.moveTo(x+64,y+64);g.lineTo(x+64+Math.cos(.35)*44,y+64+Math.sin(.35)*44);g.stroke()}
 {const [x,y]=LBL.cap;const gr=g.createRadialGradient(x+64,y+50,4,x+64,y+64,64);gr.addColorStop(0,'#3a3d42');gr.addColorStop(1,'#0b0c0d');g.fillStyle=gr;g.beginPath();g.arc(x+64,y+64,63,0,TAU);g.fill();g.fillStyle='#e01b24';g.font=`italic 800 62px ${RACE}`;g.textAlign='center';g.textBaseline='middle';g.fillText('R9',x+62,y+68)}
 {const [x,y,w,h]=LBL.chest;g.fillStyle='#fff';g.font=`italic 800 44px ${RACE}`;g.textAlign='center';g.textBaseline='middle';g.fillText('REDLINE NINE',x+w/2,y+h/2+2)}
 {const [x,y,w,h]=LBL.wordmark;g.fillStyle='#e9ebee';g.font=`italic 800 70px ${RACE}`;g.textAlign='center';g.textBaseline='middle';g.fillText('REDLINE NINE',x+w/2,y+h/2+4)}
 // posters (fictional events)
 for(const [k,hue,title,sub] of [['poster1',356,'TIME ATTACK','SERIES 2026 · ROUND 9'],['poster2',205,'NIGHT RUN','HIGHWAY 9 · MIDNIGHT']]){
  const [x,y,w,h]=LBL[k],gr=g.createLinearGradient(x,y,x,y+h);gr.addColorStop(0,`hsl(${hue},70%,12%)`);gr.addColorStop(.6,`hsl(${hue},75%,30%)`);gr.addColorStop(1,'#0b0b0d');g.fillStyle=gr;g.fillRect(x,y,w,h)
  g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.strokeStyle=`hsla(${hue},90%,62%,.55)`;for(let i=0;i<18;i++){g.lineWidth=1+i%3;g.beginPath();g.moveTo(x-20,y+120+i*13);g.lineTo(x+w+20,y+60+i*17);g.stroke()}
  g.fillStyle='rgba(0,0,0,.85)';g.beginPath();g.moveTo(x+20,y+262);g.bezierCurveTo(x+60,y+232,x+120,y+222,x+170,y+228);g.lineTo(x+236,y+250);g.lineTo(x+238,y+266);g.closePath();g.fill()
  g.fillStyle='#fff';for(const cx of [x+66,x+196]){g.beginPath();g.arc(cx,y+266,15,0,TAU);g.fill()};g.restore()
  g.fillStyle='#fff';g.textAlign='left';g.font=`italic 800 44px ${RACE}`;g.fillText(title,x+18,y+60);g.font=`700 18px ${DIG}`;g.fillText(sub,x+20,y+88);g.font=`italic 800 24px ${RACE}`;g.fillText('REDLINE NINE',x+18,y+h-22)}
 box('staff','#f5f5f2','#111','AUTHORISED',`800 30px ${BODY}`,'PERSONNEL ONLY')
 {const [x,y]=LBL.speedo;g.fillStyle='#0d0e10';g.beginPath();g.arc(x+64,y+64,62,0,TAU);g.fill();g.strokeStyle='#e01b24';g.lineWidth=6;g.beginPath();g.arc(x+64,y+64,50,Math.PI*.75,Math.PI*2.25);g.stroke()}
 {const [x,y]=LBL.nosmoke;g.fillStyle='#fff';g.fillRect(x+4,y+4,120,120);g.strokeStyle='#c4161c';g.lineWidth=10;g.beginPath();g.arc(x+64,y+64,48,0,TAU);g.moveTo(x+30,y+30);g.lineTo(x+98,y+98);g.stroke()}
 for(const [k2,t] of [['n01','01'],['n02','02']]){const [x,y,w,h]=LBL[k2];g.fillStyle='#e3ad16';g.font=`italic 800 118px ${RACE}`;g.textAlign='center';g.textBaseline='middle';g.fillText(t,x+w/2,y+h/2+6)}
 {const [x,y,w,h]=LBL.floorlogo;g.fillStyle='#b4b7bc';g.textAlign='center';g.textBaseline='middle';g.font=`italic 800 120px ${RACE}`;g.fillText('R9',x+w/2,y+h/2-30);g.font=`italic 800 40px ${RACE}`;g.fillText('REDLINE NINE PERFORMANCE',x+w/2,y+h/2+62)}
}
// Emissive atlas (additive, unlit). 2048x1024.
const EMS={sign:[0,0,2048,560],exit:[0,560,512,224],laptop:[512,560,512,320],neon:[1024,560,1024,464],clock:[0,784,512,240]}
function drawEmissive(c){
 const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,2048,1024)
 {const [x,y,w,h]=EMS.sign;g.save();g.textAlign='center';g.textBaseline='alphabetic'
  const big=`italic 800 250px ${RACE}`,small=`italic 700 92px ${RACE}`
  for(const [blur,a] of [[42,.55],[16,.6],[0,1]]){g.shadowColor=blur?'rgba(255,255,255,.9)':'transparent';g.shadowBlur=blur;g.fillStyle=`rgba(255,255,255,${a})`;g.font=big;g.fillText('REDLINE NINE',x+w/2,y+300)}
  g.shadowColor='rgba(255,40,30,1)';g.shadowBlur=26;g.fillStyle='#ff3326';g.fillRect(x+w/2-760,y+344,1520,12)
  g.shadowBlur=0;g.font=small;g.fillStyle='#ffffff';const s='P E R F O R M A N C E';g.fillText(s,x+w/2,y+470);g.restore()}
 {const [x,y,w,h]=EMS.exit;g.fillStyle='#0d7a3a';g.fillRect(x+8,y+8,w-16,h-16);g.fillStyle='#e9fff0';g.font=`800 120px ${BODY}`;g.textAlign='center';g.textBaseline='middle';g.fillText('EXIT',x+w/2+40,y+h/2+6);g.fillRect(x+40,y+h/2-6,90,12);g.beginPath();g.moveTo(x+30,y+h/2);g.lineTo(x+70,y+h/2-34);g.lineTo(x+70,y+h/2+34);g.fill()}
 {const [x,y,w,h]=EMS.laptop;g.fillStyle='#071019';g.fillRect(x,y,w,h);g.strokeStyle='#1c3a52';g.lineWidth=1;for(let i=0;i<10;i++){g.beginPath();g.moveTo(x,y+30+i*28);g.lineTo(x+w,y+30+i*28);g.stroke()}
  g.strokeStyle='#ff4a3a';g.lineWidth=3;g.beginPath();for(let i=0;i<=60;i++){const t=i/60;g.lineTo(x+20+t*(w-40),y+h-30-(Math.sin(t*3)*.4+t*.55)*(h-80))}g.stroke()
  g.strokeStyle='#3ad1ff';g.beginPath();for(let i=0;i<=60;i++){const t=i/60;g.lineTo(x+20+t*(w-40),y+h-40-(Math.sin(t*2.2+.4)*.45+.3)*(h-90))}g.stroke()
  g.fillStyle='#e8f4ff';g.font=`700 26px ${DIG}`;g.textAlign='left';g.fillText('R9 DIAG · LIVE DATA',x+18,y+28)}
 {const [x,y,w,h]=EMS.neon;g.save();g.textAlign='center';g.textBaseline='middle';g.lineJoin='round'
  for(const [blur,lw,col] of [[30,10,'rgba(255,40,40,.9)'],[10,6,'rgba(255,80,70,1)'],[0,2.5,'#ffd8d0']]){g.shadowColor='rgba(255,30,30,1)';g.shadowBlur=blur;g.strokeStyle=col;g.lineWidth=lw;g.font=`italic 800 300px ${RACE}`;g.strokeText('R9',x+w/2,y+h/2-40)}
  g.shadowBlur=14;g.fillStyle='#ffe8e2';g.font=`italic 700 64px ${RACE}`;g.fillText('BUILT  NOT  BOUGHT',x+w/2,y+h-60);g.restore()}
 {const [x,y,w,h]=EMS.clock;g.fillStyle='#050505';g.fillRect(x+6,y+6,w-12,h-12);g.save();g.shadowColor='#ff2a1a';g.shadowBlur=18;g.fillStyle='#ff3b2a';g.font=`700 150px ${DIG}`;g.textAlign='center';g.textBaseline='middle';g.fillText('21:49',x+w/2,y+h/2+6);g.restore()}
}
// Default dyno read-out for the wall screen (the lead can draw its own: screen.userData.ctx).
function drawDyno(g,w,h,t=0){
 const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#0b1118');gr.addColorStop(1,'#04070a');g.fillStyle=gr;g.fillRect(0,0,w,h)
 const L=w*.07,R=w*.95,Tp=h*.2,B=h*.86
 g.strokeStyle='rgba(120,160,200,.16)';g.lineWidth=1
 for(let i=0;i<=8;i++){const x=lerp(L,R,i/8);g.beginPath();g.moveTo(x,Tp);g.lineTo(x,B);g.stroke()}
 for(let i=0;i<=5;i++){const y=lerp(Tp,B,i/5);g.beginPath();g.moveTo(L,y);g.lineTo(R,y);g.stroke()}
 const sweep=Math.min(1,(t%9)/6.5)
 const curve=(f,col,width)=>{g.strokeStyle=col;g.lineWidth=width;g.beginPath();for(let i=0;i<=120*sweep;i++){const x=i/120;g.lineTo(lerp(L,R,x),lerp(B,Tp,f(x)))}g.stroke()}
 const hp=x=>Math.min(.95,.08+x*1.05-x*x*.25-Math.max(0,x-.86)*1.2),tq=x=>.42+Math.sin(Math.min(1,x*1.6)*Math.PI*.5)*.38-Math.max(0,x-.6)*.55
 g.shadowColor='rgba(255,60,40,.8)';g.shadowBlur=12;curve(hp,'#ff3b2a',w*.004);g.shadowColor='rgba(60,200,255,.8)';curve(tq,'#36c8ff',w*.004);g.shadowBlur=0
 g.fillStyle='#e9eef3';g.textAlign='left';g.textBaseline='alphabetic';g.font=`italic 800 ${h*.085|0}px ${RACE}`;g.fillText('REDLINE NINE',L,h*.12);g.fillStyle='#ff3b2a';g.fillText('DYNO',L+g.measureText('REDLINE NINE ').width,h*.12)
 g.textAlign='right';g.fillStyle='#ff3b2a';g.font=`700 ${h*.07|0}px ${DIG}`;g.fillText((612*sweep|0)+' HP',R,h*.1);g.fillStyle='#36c8ff';g.fillText((745*Math.min(1,sweep*1.3)|0)+' NM',R,h*.17)
 g.fillStyle='rgba(200,215,230,.7)';g.font=`600 ${h*.035|0}px ${BODY}`;g.textAlign='center';for(let i=0;i<=8;i++)g.fillText(String(1000+i*1000),lerp(L,R,i/8),B+h*.055)
 g.textAlign='left';g.fillText('RPM',L,h*.97);g.fillStyle='rgba(255,255,255,.08)';g.fillRect(lerp(L,R,sweep)-1,Tp,2,B-Tp)
}

// ------------------------------------------------------------------ floor textures
function floorTextures(q,ao,r){
 const W=q===0?1024:2048,H=Math.round(W*2*RZ/(2*RX)),c=canvas(W,H),g=c.getContext('2d'),rc=canvas(W/2,H/2),gr=rc.getContext('2d')
 const sx=W/(2*RX),sz=H/(2*RZ)
 g.fillStyle='#777673';g.fillRect(0,0,W,H)
 cloud(g,W,H,W/10,.35,r);cloud(g,W,H,W/36,.25,r);cloud(g,W,H,W/120,.18,r,'overlay',.4)
 // roughness canvas: R unused, G roughness, B = concrete detail mask
 gr.fillStyle='rgb(0,60,255)';gr.fillRect(0,0,W/2,H/2);cloud(gr,W/2,H/2,W/40,.25,r,'overlay')
 const world=(ctx,s=1)=>ctx.setTransform(sx*s,0,0,sz*s,RX*sx*s,RZ*sz*s)
 const both=(fn)=>{world(g);fn(g,0);world(gr,.5);fn(gr,1);g.setTransform(1,0,0,1,0,0);gr.setTransform(1,0,0,1,0,0)}
 // polishing swirls
 both((x,m)=>{for(let i=0;i<160;i++){const cx=(r()*2-1)*RX,cz=(r()*2-1)*RZ,rr=.4+r()*1.4;x.strokeStyle=m?`rgba(0,${50+r()*40|0},255,.25)`:(r()<.5?'rgba(255,255,255,.035)':'rgba(0,0,0,.03)');x.lineWidth=.08+r()*.25;x.beginPath();x.arc(cx,cz,rr,r()*TAU,r()*TAU);x.stroke()}})
 // tyre marks from the doors into the bays, oil drips, water rings
 both((x,m)=>{
  for(const s of [-1,1])for(const off of [-.8,.8]){x.strokeStyle=m?'rgba(0,120,255,.35)':'rgba(20,18,16,.07)';x.lineWidth=.24;x.beginPath();x.moveTo(s*3.5+off,-RZ);x.bezierCurveTo(s*3.8+off,-6.5,s*7+off,-6,s*7.3+off,-3.2);x.stroke()}
  for(const [cx,cz,n] of [[LIFT2[0],LIFT2[1],7],[LIFT4[0],LIFT4[1],9],[-9.9,-8.4,5],[9.8,-8.4,3],[-10.2,-3.9,3]])for(let i=0;i<n;i++){const px=cx+(r()-.5)*2.2,pz=cz+(r()-.5)*2.6,rr=.05+r()*.32,rg=x.createRadialGradient(px,pz,0,px,pz,rr);rg.addColorStop(0,m?'rgba(0,25,255,.7)':'rgba(28,22,14,.4)');rg.addColorStop(1,m?'rgba(0,25,255,0)':'rgba(28,22,14,0)');x.fillStyle=rg;x.beginPath();x.arc(px,pz,rr,0,TAU);x.fill()}
  if(!m)for(let i=0;i<10;i++){x.strokeStyle='rgba(255,255,255,.04)';x.lineWidth=.02;x.beginPath();x.arc((r()*2-1)*RX,(r()*2-1)*RZ,.1+r()*.3,0,TAU);x.stroke()}
 })
 // hairline cracks
 both((x,m)=>{const rr=rng(77);for(let i=0;i<14;i++){let px=(rr()*2-1)*RX,pz=(rr()*2-1)*RZ,a=rr()*TAU;x.strokeStyle=m?'rgba(0,160,255,.6)':'rgba(40,38,36,.35)';x.lineWidth=.012;x.beginPath();x.moveTo(px,pz);for(let k=0;k<26;k++){a+=(rr()-.5)*.9;px+=Math.cos(a)*.09;pz+=Math.sin(a)*.09;x.lineTo(px,pz)}x.stroke()}})
 // saw-cut joints (3.7 m grid)
 both((x,m)=>{for(let i=-2;i<=2;i++){const p=i*3.7;for(const [x0,z0,x1,z1] of [[p,-RZ,p,RZ],[-RX,p,RX,p]]){x.strokeStyle=m?'rgba(0,200,255,1)':'rgba(46,45,43,.85)';x.lineWidth=.014;x.beginPath();x.moveTo(x0,z0);x.lineTo(x1,z1);x.stroke();if(!m){x.strokeStyle='rgba(255,255,255,.12)';x.lineWidth=.008;x.beginPath();x.moveTo(x0+.014*(x0===x1),z0+.014*(z0===z1));x.lineTo(x1+.014*(x0===x1),z1+.014*(z0===z1));x.stroke()}}}})
 // trench drain by the doors
 both((x,m)=>{x.fillStyle=m?'rgb(0,150,0)':'#3b3c3e';x.fillRect(-6,-8.35,12,.16);if(!m){x.fillStyle='#16171a';for(let px=-5.98;px<6;px+=.035)x.fillRect(px,-8.33,.018,.12)}})
 // baked ambient occlusion under props and along walls
 for(const a of ao){const [cx,cz,w,d,rot=0,s=.55,b=.18]=a;g.save();world(g);g.translate(cx,cz);g.rotate(rot);g.filter=`blur(${Math.max(1,b*sx)|0}px)`;g.fillStyle=`rgba(0,0,0,${s})`;g.fillRect(-w/2,-d/2,w,d);g.restore()}
 world(g);g.filter='none'
 const edge=(x0,z0,w,d,a,b,c,e)=>{const lg=g.createLinearGradient(a,b,c,e);lg.addColorStop(0,'rgba(0,0,0,.45)');lg.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=lg;g.fillRect(x0,z0,w,d)}
 edge(-RX,-RZ,.6,2*RZ,-RX,0,-RX+.6,0);edge(RX-.6,-RZ,.6,2*RZ,RX,0,RX-.6,0);edge(-RX,-RZ,2*RX,.6,0,-RZ,0,-RZ+.6);edge(-RX,RZ-.6,2*RX,.6,0,RZ,0,RZ-.6)
 g.setTransform(1,0,0,1,0,0)
 // epoxy display bay + markings + safety lines
 both((x,m)=>{
  x.fillStyle=m?'rgb(0,28,0)':'#33363b';x.fillRect(-BAY_X,-BAY_Z,BAY_X*2,BAY_Z*2)
  if(!m){const rr=rng(5);for(let i=0;i<14000;i++){x.fillStyle=rr()<.5?'rgba(170,176,184,.07)':'rgba(8,8,10,.14)';x.fillRect(-BAY_X+rr()*BAY_X*2,-BAY_Z+rr()*BAY_Z*2,.008,.008)}}
  x.strokeStyle=m?'rgb(0,90,0)':'#d7d9dc';x.lineWidth=.06;x.strokeRect(-BAY_X+.14,-BAY_Z+.14,BAY_X*2-.28,BAY_Z*2-.28)
  x.fillStyle=m?'rgb(0,90,0)':'#c8161e';for(const [ax,az] of [[-1,-1],[1,-1],[-1,1],[1,1]]){const cx=ax*(BAY_X-.11),cz=az*(BAY_Z-.11);x.fillRect(Math.min(cx,cx-ax*.7),Math.min(cz,cz-az*.07),.7,.07);x.fillRect(Math.min(cx,cx-ax*.07),Math.min(cz,cz-az*.7),.07,.7)}

  // yellow safety lines around the side bays and keep-clear hatching
  x.strokeStyle=m?'rgb(0,100,0)':'#e3ad16';x.lineWidth=.1
  x.strokeRect(-10.25,LIFT2[1]-3.9,5.5,7.8);x.strokeRect(4.75,LIFT4[1]-4.3,5.5,8.6)
  for(const [hx,hz,hw,hd] of [[9.55,-9.45,1.4,1.5],[10.15,-2.6,.8,1.5]]){x.save();x.beginPath();x.rect(hx-hw/2,hz,hw,hd);x.clip();x.fillStyle=m?'rgb(0,100,0)':'#e3ad16';x.fillRect(hx-hw/2,hz,hw,hd);x.strokeStyle=m?'rgb(0,100,0)':'#141416';x.lineWidth=.12;for(let k=-10;k<10;k++){x.beginPath();x.moveTo(hx-hw/2+k*.3,hz);x.lineTo(hx-hw/2+k*.3+hd,hz+hd);x.stroke()}x.restore()}
 })
 const t=tex(c),tr=tex(rc,{srgb:false})
 return {map:t,rough:tr,w:W,h:H}
}
function floorDetail(q,r){ // 2 m tile: R colour multiplier, G roughness multiplier; separate normal map
 const S=q===2?2048:1024,c=canvas(S,S),g=c.getContext('2d',{willReadFrequently:true}),hc=canvas(S,S),h=hc.getContext('2d',{willReadFrequently:true}),k=S/1024
 g.fillStyle='rgb(128,128,0)';g.fillRect(0,0,S,S);h.fillStyle='#808080';h.fillRect(0,0,S,S)
 cloud(g,S,S,48*k,.25,r,'overlay',.8);cloud(h,S,S,6*k,.2,r,'overlay',.5)
 // fine salt-and-pepper aggregate (direct pixel writes: fast at 2048²)
 {const id=g.getImageData(0,0,S,S),d=id.data,hd=h.getImageData(0,0,S,S),e=hd.data,p=.06/(k*k)
  for(let i=0;i<d.length;i+=4){const v=r();if(v<p){const t=v/p;if(t<.5){d[i]=70+t*80|0;d[i+1]=118}else{d[i]=150+t*70|0;d[i+1]=100}}else if(v>1-.0007){d[i]=60;d[i+1]=230;e[i]=e[i+1]=e[i+2]=40}}
  g.putImageData(id,0,0);h.putImageData(hd,0,0)}
 // exposed larger aggregate (polished cross sections)
 for(let i=0;i<2600*k;i++){const x=r()*S,y=r()*S,rr=(1.5+r()*r()*5)*k,v=r();g.fillStyle=`rgb(${v<.6?95+v*40|0:150+v*50|0},${100+r()*20|0},0)`;g.beginPath();g.ellipse(x,y,rr,rr*(.5+r()*.5),r()*3,0,TAU);g.fill()
  h.fillStyle='rgba(150,150,150,.5)';h.beginPath();h.ellipse(x,y,rr,rr*.7,0,0,TAU);h.fill()}
 // air voids / pinholes
 for(let i=0;i<900*k;i++){const x=r()*S,y=r()*S,rr=(.8+r()*1.4)*k;g.fillStyle='rgb(60,230,0)';g.beginPath();g.arc(x,y,rr,0,TAU);g.fill();h.fillStyle='#202020';h.beginPath();h.arc(x,y,rr,0,TAU);h.fill()}
 // trowel / burnish arcs
 for(let i=0;i<120;i++){const x=r()*S,y=r()*S,rr=(60+r()*200)*k,a=r()*TAU;g.strokeStyle=`rgba(${r()<.5?110:150},${100+r()*20|0},0,.12)`;g.lineWidth=(6+r()*20)*k;g.beginPath();g.arc(x,y,rr,a,a+.6+r());g.stroke();h.strokeStyle='rgba(160,160,160,.18)';h.lineWidth=2*k;h.beginPath();h.arc(x,y,rr,a,a+.6+r());h.stroke()}
 return {data:tex(c,{srgb:false,rep:true}),n:tex(normalFrom(hc,1.6),{srgb:false,rep:true})}
}

// ------------------------------------------------------------------ props
function toolChest(k,P,{w=1.36,h=1.0,d=.6,top=0,body='red',drawers=[.07,.07,.09,.09,.11,.14,.2],detail=true,label=true}){
 const cy=.135
 k.add('black',BX(w-.03,h-.02,d-.02),P,M(0,cy+h/2,-.006))
 for(const s of [-1,1])k.add(body,BX(.016,h,d),P,M(s*(w/2-.008),cy+h/2,0))
 k.add(body,BX(w,.03,d),P,M(0,cy+.015,0));k.add('rubber',BX(w-.01,.02,d-.01),P,M(0,cy+h+.01,0))
 const fill=(y0,hh,list,ww)=>{const tot=list.reduce((a,b)=>a+b,0),sc=(hh-.02)/tot;let y=y0+hh-.01;for(const dh0 of list){const dh=dh0*sc;k.add(body,BX(ww-.05,dh-.012,.02),P,M(0,y-dh/2,d/2+.004));k.add('alu',RB(ww-.2,.02,.03,.008,2),P,M(0,y-.026,d/2+.026));y-=dh}}
 fill(cy+.03,h-.03,drawers,w)
 if(detail)for(const [sx,sz] of [[-1,-1],[1,-1],[-1,1],[1,1]]){const x=sx*(w/2-.09),z=sz*(d/2-.09);k.add('chrome',BX(.06,.05,.05),P,M(x,cy-.03,z));k.add('rubber',CY(.05,.05,.04,14),P,M(x,.052,z+.012,0,0,Math.PI/2))}
 if(detail){k.add('chrome',CY(.013,.013,d*.72,10),P,M(w/2+.055,cy+h-.14,0,0,Math.PI/2));for(const s of [-1,1])k.add('chrome',BX(.06,.02,.02),P,M(w/2+.03,cy+h-.14,s*d*.33))}
 if(label)k.add('label',decal(.5,.125,'chest'),P,M(-w/2-.0015,cy+h*.62,0,-Math.PI/2))
 if(top){const y0=cy+h+.02,th=top,tw=w-.04,td=d-.1
  k.add('black',BX(tw-.03,th,td-.02),P,M(0,y0+th/2,-.02))
  for(const s of [-1,1])k.add(body,BX(.016,th,td),P,M(s*(tw/2-.008),y0+th/2,-.02))
  k.add(body,BX(tw,.04,td+.02),P,M(0,y0+th-.02,-.02))
  const lid=new T.Matrix4().multiplyMatrices(P,M(0,y0+th,-.02))
  k.add(body,RB(tw,.06,td,.02),lid,M(0,.03,0,0,-Math.PI/2))
  fill(y0+.01,th-.05,[.05,.05,.06,.06,.08],tw)
  if(detail)for(const s of [-1,1])k.add('chrome',BX(.03,.03,.16),P,M(s*(tw/2+.016),y0+th*.6,-.02))
 }
}
function decal(w,h,key,atlas=LBL,size=[1024,1024]){const [x,y,cw,ch]=atlas[key],[W,H]=size;return PL(w,h,[x/W,1-(y+ch)/H,(x+cw)/W,1-y/H])}
function twoPostLift(k,P,detail){
 const half=1.68,H=3.85
 for(const s of [-1,1]){
  const C=mul(P,M(s*half,0,0))
  k.add('lift',BX(.34,H,.3),C,M(0,H/2,0));k.add('steel',BX(.5,.02,.46),C,M(0,.01,0))
  k.add('black',BX(.06,H-.3,.12),C,M(-s*.2,H/2,0))
  k.add('yellow',BX(.02,1.6,.08),C,M(s*.17,1.3,.0))
  k.add('label',decal(.16,.32,'lift'),C,M(0,1.75,.151))
  // carriage + swing arms (raised to ~0.45 m, arms swung in)
  const cy=.45;k.add('red',BX(.26,.5,.32),C,M(-s*.22,cy,0))
  for(const dz of [-1,1]){
   const a=-s*(Math.PI/2)+dz*s*.62,arm=mul(C,M(-s*.3,cy-.18,dz*.1,a))
   k.add('lift',BX(.12,.08,1.05),arm,M(0,0,.52));k.add('lift',BX(.09,.06,.55),arm,M(0,0,1.15))
   k.add('rubber',CY(.075,.075,.05,18),arm,M(0,.07,1.36));k.add('yellow',CY(.05,.05,.04,14),arm,M(0,.03,1.36))
  }
  if(detail)for(let i=0;i<4;i++)k.add('chrome',CY(.012,.012,.02,6),C,M(s*(.18-(i%2)*.36)*.6,.025,(i>1?.18:-.18)))
 }
 k.add('lift',BX(half*2+.34,.18,.2),P,M(0,H+.09,0));k.add('yellow',CY(.015,.015,half*2-.4,8),P,M(0,H-.12,0,0,0,Math.PI/2))
 // power unit on the left column
 const U=mul(P,M(-half-.26,1.25,.02))
 k.add('grey',CY(.085,.085,.3,16),U,M(0,.2,0));k.add('alu',BX(.12,.12,.14),U,M(0,0,0));k.add('plastic',BX(.11,.28,.11),U,M(0,-.22,0))
 k.add('black',BX(.14,.18,.08),mul(P,M(-half,1.55,.2)),M());k.add('red',CY(.018,.018,.02,10),mul(P,M(-half,1.58,.245)),M(0,0,0,0,Math.PI/2))
 if(detail){
  k.add('rubber',TU([[-half-.2,1.1,.06],[-half-.05,.5,.1],[-half+.1,.2,.12],[-half+.14,1.5,.12],[-half+.12,H-.05,.1],[0,H+.02,.12],[half-.12,H-.05,.1],[half-.12,.5,.12]],.012,72,6),P)
  k.add('chrome',TU([[-half,H+.02,-.08],[0,H+.04,-.08],[half,H+.02,-.08]],.005,8,4),P)
 }
}
function fourPostLift(k,P,detail){
 const hx=1.55,hz=2.95,h=1.25
 for(const sx of [-1,1])for(const sz of [-1,1]){const C=mul(P,M(sx*hx,0,sz*hz));k.add('lift',BX(.24,2.45,.24),C,M(0,1.225,0));k.add('steel',BX(.36,.02,.36),C,M(0,.01,0));k.add('lift',BX(.3,.04,.3),C,M(0,2.47,0));if(detail){k.add('chrome',CY(.006,.006,2.3,5),C,M(-sx*.14,1.2,0));k.add('label',decal(.12,.24,'lift'),C,M(0,1.6,sz*.121,sz<0?Math.PI:0))}}
 for(const sz of [-1,1]){k.add('lift',BX(hx*2+.3,.22,.34),P,M(0,h,sz*hz));k.add('yellow',BX(.06,.06,.06),P,M(0,h+.14,sz*hz))}
 for(const sx of [-1,1]){
  const R=mul(P,M(sx*.56,h+.12,0))
  k.add('diamond',BX(.52,.025,5.8),R,M(0,.02,0));k.add('lift',BX(.06,.14,5.8),R,M(-.24,-.05,0));k.add('lift',BX(.06,.14,5.8),R,M(.24,-.05,0))
  k.add('yellow',BX(.5,.07,.08),R,M(0,.07,2.62))
  // approach ramp hanging from the -z end
  const ramp=mul(R,M(0,0,-2.9,0,-1.02));k.add('diamond',BX(.5,.025,1.0),ramp,M(0,0,-.5));k.add('lift',BX(.04,.1,1),ramp,M(-.25,-.04,-.5));k.add('lift',BX(.04,.1,1),ramp,M(.25,-.04,-.5))
 }
 k.add('lift',CY(.06,.06,4.6,14),P,M(.56,h-.12,0,0,Math.PI/2));k.add('chrome',CY(.03,.03,.9,10),P,M(.56,h-.12,2.5,0,Math.PI/2))
 if(detail){k.add('red',BX(.9,.1,.42),P,M(0,h+.02,.8));k.add('black',BX(.4,.5,.3),P,M(-hx-.28,1.0,-hz));k.add('label',decal(.4,.2,'caution'),P,M(-hx-.28,1.6,-hz+.155))}
}
function tyreGeo(rin,rout,w,seg){
 const p=[[rin,-w*.42],[rin+.012,-w*.47],[lerp(rin,rout,.35),-w*.5],[lerp(rin,rout,.72),-w*.5],[rout-.014,-w*.46],[rout,-w*.36],[rout+.002,-w*.12],[rout+.002,w*.12],[rout,w*.36],[rout-.014,w*.46],[lerp(rin,rout,.72),w*.5],[lerp(rin,rout,.35),w*.5],[rin+.012,w*.47],[rin,w*.42],[rin-.002,-w*.42]]
 return LA(p,seg)
}
function tyreRack(k,P,r,detail,seg){
 const L=5,D=.55,levels=[.22,1.0,1.78]
 for(let i=0;i<4;i++){const x=-L/2+i*L/3;for(const z of [-D/2,D/2])k.add('steel',BX(.06,2.4,.06),P,M(x,1.2,z));for(const y of [.6,1.4,2.2])k.add('steel',BX(.03,.03,D),P,M(x,y,0))}
 for(const y of levels)for(const z of [-.16,.16])k.add('alu',CY(.022,.022,L,10),P,M(0,y,z,0,0,Math.PI/2))
 const tg=tyreGeo(.24,.33,.25,seg)
 for(const y of levels){let x=-L/2+.2;while(x<L/2-.2){if(r()<.82)k.add('tyre',tg,P,M(x,y+.31,0,0,0,Math.PI/2));x+=.268}}
}
function tyreStack(k,P,n,seg,r){const tg=tyreGeo(.24,.33,.25,seg);for(let i=0;i<n;i++)k.add('tyre',tg,P,M((r()-.5)*.03,.125+i*.25,(r()-.5)*.03,r()*TAU))}
// ---- performance parts
function turbo(k,P){
 k.add('alu',TO(.085,.05,10,28),P,M(0,0,.05));k.add('alu',CY(.06,.07,.1,20),P,M(0,0,.13,0,Math.PI/2));k.add('black',TO(.055,.008,6,20),P,M(0,0,.18))
 k.add('alu',CY(.035,.035,.14,14),P,M(.1,.04,.05,0,0,Math.PI/2))
 k.add('grey',CY(.05,.05,.08,14),P,M(0,0,-.02,0,Math.PI/2))
 k.add('steel',TO(.075,.045,10,24),P,M(0,0,-.1));k.add('steel',BX(.1,.09,.02),P,M(0,-.09,-.1))
}
function brakeKit(k,P,cal='red'){
 k.add('rotor',CY(.175,.175,.032,40),P,M(0,0,0,0,Math.PI/2));k.add('alu',CY(.095,.095,.06,28),P,M(0,0,.02,0,Math.PI/2))
 for(let i=0;i<5;i++){const a=i/5*TAU;k.add('chrome',CY(.008,.008,.08,6),P,M(Math.cos(a)*.056,Math.sin(a)*.056,.03,0,Math.PI/2))}
 const s=new T.Shape();s.absarc(0,0,.19,Math.PI*.18,Math.PI*.62,false);s.absarc(0,0,.115,Math.PI*.62,Math.PI*.18,true)
 const cg=EX(s,.07,.012,10);cg.translate(0,0,-.035);k.add(cal,cg,P,M(0,0,0));k.add('label',decal(.09,.034,'chest'),P,M(Math.cos(1.25)*.165,Math.sin(1.25)*.165,.048,0,0,1.25-Math.PI/2))
}
function coilover(k,P,col='red'){
 k.add('gold',CY(.024,.024,.34,14),P,M(0,.2,0));k.add('chrome',CY(.011,.011,.14,8),P,M(0,.43,0));k.add('black',CY(.05,.05,.022,18),P,M(0,.5,0));k.add('gold',CY(.046,.046,.02,18),P,M(0,.14,0))
 const pts=[];for(let i=0;i<=96;i++){const a=i/96*TAU*6.5;pts.push([Math.cos(a)*.044,.16+i/96*.3,Math.sin(a)*.044])}
 k.add(col,TU(pts,.0075,140,6),P);k.add('alu',BX(.06,.03,.03),P,M(0,.03,0));k.add('alu',CY(.016,.016,.06,10),P,M(0,.02,0,0,0,Math.PI/2))
}
function exhaustTips(k,P){for(const x of [-.07,.07]){k.add('ti',CY(.052,.052,.16,24,true),P,M(x,0,0,0,Math.PI/2));k.add('black',CY(.046,.046,.005,20),P,M(x,0,-.06,0,Math.PI/2));k.add('ti',TO(.051,.004,6,24),P,M(x,0,.08))}}
function intercooler(k,P){k.add('fins',BX(.56,.26,.06),P,M());for(const s of [-1,1]){k.add('alu',RB(.08,.3,.08,.02),P,M(s*.32,0,0));k.add('alu',CY(.03,.03,.08,12),P,M(s*.32,.1,.05,0,Math.PI/2))}}
function cardboard(k,P,w,h,d){k.add('cardboard',BX(w,h,d),P,M(0,h/2,0))}
function airFilter(k,P){k.add('red',CY(.055,.08,.15,18),P,M(0,.075,0));k.add('chrome',CY(.08,.08,.012,18),P,M(0,.006,0));k.add('chrome',CY(.05,.05,.012,18),P,M(0,.152,0))}
function shelving(k,P,r,detail,flip=false){
 const W=3.0,D=.56,ys=[.12,.72,1.32,1.92]
 for(const x of [-W/2,W/2])for(const z of [-D/2,D/2])k.add('steel',BX(.045,2.25,.045),P,M(x,1.125,z))
 for(const y of ys){k.add('steel',BX(W,.03,D),P,M(0,y,0));k.add('red',BX(W,.06,.015),P,M(0,y-.02,D/2))}
 const s=f=>flip?-f:f
 // bottom: boxes + muffler
 cardboard(k,mul(P,M(s(-1.05),ys[0]+.015,0)),.5,.36,.42);cardboard(k,mul(P,M(s(-.5),ys[0]+.015,.02)),.42,.28,.38);cardboard(k,mul(P,M(s(-.55),ys[0]+.3,.02)),.34,.22,.3)
 k.add('ti',CY(.13,.13,.6,24),P,M(s(.55),ys[0]+.15,.02,0,0,Math.PI/2,1,1,.72));k.add('ti',CY(.035,.035,.9,12),P,M(s(.55),ys[0]+.15,.02,0,0,Math.PI/2))
 // shelf 2: turbos, intercooler, filters
 turbo(k,mul(P,M(s(-1.1),ys[1]+.14,0,.6)));turbo(k,mul(P,M(s(-.62),ys[1]+.14,.02,-.4)));intercooler(k,mul(P,M(s(.15),ys[1]+.16,-.05,0,-.1)));airFilter(k,mul(P,M(s(.85),ys[1]+.015,.05)));airFilter(k,mul(P,M(s(1.15),ys[1]+.015,-.05)))
 // shelf 3: coilovers + brake kit standing
 for(let i=0;i<4;i++)coilover(k,mul(P,M(s(-1.2+i*.2),ys[2]+.015,.0)),'red')
 brakeKit(k,mul(P,M(s(.55),ys[2]+.2,0,flip?Math.PI:0,-.05)))
 // top shelf: tips + boxes
 exhaustTips(k,mul(P,M(s(-1.0),ys[3]+.07,0,.3)));exhaustTips(k,mul(P,M(s(-.55),ys[3]+.07,.05,-.2)));cardboard(k,mul(P,M(s(.25),ys[3]+.015,0)),.46,.3,.4);cardboard(k,mul(P,M(s(.85),ys[3]+.015,0)),.36,.24,.34)
}
function carbonWing(k,P){
 const s=new T.Shape();s.moveTo(0,0);s.bezierCurveTo(.05,.028,.2,.032,.34,.006);s.lineTo(.34,0);s.bezierCurveTo(.2,.012,.06,-.006,0,0)
 const g=EX(s,1.7,0,16);g.translate(-.17,0,-.85);k.add('carbon',g,P,M(0,0,0,Math.PI/2))
 for(const x of [-.86,.86])k.add('carbon',BX(.008,.26,.42),P,M(x,-.02,0));for(const x of [-.4,.4]){k.add('alu',BX(.02,.3,.08),P,M(x,-.18,.08));k.add('steel',BX(.06,.04,.12),P,M(x,-.33,.05))}
}
function exhaustSystem(k,P){
 k.add('ti',TU([[-1.4,0,0],[-.9,.02,0],[-.4,-.02,0],[0,0,0]],.035,24,12),P);k.add('ti',CY(.14,.14,.55,28),P,M(.28,0,0,0,0,Math.PI/2,1,1,.6))
 for(const z of [-.08,.08]){k.add('ti',TU([[.55,0,z*.3],[.75,0,z],[1.0,0,z]],.03,12,10),P);k.add('ti',CY(.05,.05,.15,22,true),P,M(1.06,0,z,0,0,Math.PI/2))}
 for(const x of [-1,0,.9])k.add('steel',BX(.04,.2,.04),P,M(x,.12,-.06))
}
function workbench(k,P,r,detail){
 const L=2.6,D=.76,H=.92
 for(const x of [-L/2+.06,L/2-.06])for(const z of [-D/2+.06,D/2-.06])k.add('steel',BX(.06,H-.05,.06),P,M(x,(H-.05)/2,z))
 k.add('steel',BX(L-.1,.04,D-.1),P,M(0,.18,0));k.add('wood',BX(L,.05,D),P,M(0,H-.025,0));k.add('steel',BX(L,.06,.04),P,M(0,H-.08,D/2-.02))
 k.add('black',BX(.5,.6,D-.1),P,M(L/2-.35,.52,0));for(let i=0;i<3;i++){k.add('red',BX(.46,.17,.02),P,M(L/2-.35,.72-i*.19,D/2-.04));k.add('alu',BX(.3,.015,.02),P,M(L/2-.35,.77-i*.19,D/2-.02))}
 // vice
 const V=mul(P,M(-L/2+.35,H,D/2-.12))
 k.add('blue',BX(.16,.08,.22),V,M(0,.04,0));k.add('blue',BX(.18,.1,.08),V,M(0,.13,.08));k.add('blue',BX(.18,.1,.08),V,M(0,.13,-.02));k.add('grey',BX(.17,.05,.01),V,M(0,.16,.035));k.add('chrome',CY(.012,.012,.3,8),V,M(0,.12,.2,0,Math.PI/2));k.add('chrome',CY(.01,.01,.24,8),V,M(0,.12,.35,0,0,Math.PI/2))
 if(detail){
  k.add('chrome',CY(.014,.014,.6,10),P,M(.1,H+.02,0,.3,0,Math.PI/2));k.add('black',BX(.05,.05,.06),P,M(-.2,H+.02,-.08))
  const G=mul(P,M(.55,H,-.1,.5));k.add('black',BX(.08,.17,.05),G,M(0,.09,0));k.add('red',RB(.22,.09,.08,.02),G,M(.05,.2,0));k.add('chrome',CY(.015,.015,.05,10),G,M(.18,.2,0,0,0,Math.PI/2))
  k.add('grey',BX(.36,.012,.24),P,M(-.55,H+.006,-.05,-.2))
 }
}
function slatwall(k,P,r,detail){
 const W=3.4,H=1.5;k.add('slat',BX(W,H,.02),P,M(0,0,0));k.add('alu',BX(W+.04,.03,.03),P,M(0,H/2+.015,0));k.add('alu',BX(W+.04,.03,.03),P,M(0,-H/2-.015,0))
 if(!detail)return
 // wrench set (open end + ring end), descending sizes
 for(let i=0;i<12;i++){const L=.24-i*.011,x=-1.5+i*.085,y=.5;const W2=mul(P,M(x,y-L/2,.02,0,0,Math.PI/2))
  k.add('chrome',BX(L*.78,L*.075,.006),W2,M(0,0,0))
  const o=new T.Shape(),rj=L*.12;o.absarc(0,0,rj,Math.PI-.55,-Math.PI+.55,true);o.absarc(0,0,rj*.55,-Math.PI+.55,Math.PI-.55,false);k.add('chrome',EX(o,.007,0,10),W2,M(L*.44,0,-.0035,0,0,Math.PI))
  const ring=new T.Shape();ring.absarc(0,0,L*.095,0,TAU,false);const hole=new T.Path();hole.absarc(0,0,L*.06,0,TAU,true);ring.holes.push(hole);k.add('chrome',EX(ring,.008,0,12),W2,M(-L*.44,0,-.004))
  k.add('steel',CY(.004,.004,.04,5),P,M(x,y+.02,.02,0,Math.PI/2))}
 // screwdrivers
 for(let i=0;i<8;i++){const x=-.3+i*.07;k.add(i%2?'red':'black',CY(.014,.016,.1,10),P,M(x,.34,.04));k.add('chrome',CY(.0035,.0035,.13+i*.01,6),P,M(x,.22-i*.005,.04))}
 k.add('steel',BX(.6,.02,.05),P,M(-.05,.39,.03))
 // pliers + hammers
 for(let i=0;i<4;i++){const x=.45+i*.13,Pl=mul(P,M(x,.25,.03));k.add('steel',BX(.018,.08,.01),Pl,M(0,.07,0));for(const s of [-1,1])k.add(i%2?'red':'blue',BX(.016,.14,.012),Pl,M(s*.018,-.04,0,0,0,s*.12))}
 for(let i=0;i<2;i++){const x=1.15+i*.18;k.add('steel',BX(.12,.035,.035),P,M(x,.42,.04));k.add('black',CY(.012,.014,.3,8),P,M(x,.26,.04))}
 // power tool shelf + cordless drill
 k.add('steel',BX(.7,.02,.18),P,M(.2,-.45,.09));for(let i=0;i<3;i++){const D=mul(P,M(-.05+i*.22,-.44,.1));k.add('black',BX(.06,.06,.08),D,M(0,.03,0));k.add(i===1?'yellow':'red',RB(.06,.14,.1,.015),D,M(0,.13,0));k.add('red',BX(.07,.04,.18),D,M(0,.22,.04))}
}
function compressor(k,P,detail){
 k.add('red',CY(.28,.28,.95,28),P,M(0,.64,0));k.add('red',SP(.28,28,10,0,Math.PI/2),P,M(0,1.115,0,0,0,0,1,.45,1));k.add('red',SP(.28,28,10,Math.PI/2,Math.PI/2),P,M(0,.165,0,0,0,0,1,.45,1))
 for(let i=0;i<3;i++){const a=i/3*TAU;k.add('steel',BX(.05,.16,.05),P,M(Math.cos(a)*.2,.08,Math.sin(a)*.2))}
 const top=mul(P,M(0,1.2,0));k.add('steel',BX(.5,.025,.4),top,M(0,0,0))
 k.add('grey',CY(.1,.1,.28,18),top,M(-.08,.11,-.06,0,0,Math.PI/2));k.add('black',BX(.12,.18,.12),top,M(.12,.1,.06))
 for(let i=0;i<6;i++)k.add('alu',CY(.07,.07,.008,16),top,M(.12,.2+i*.018,.06))
 k.add('red',BX(.04,.2,.34),top,M(-.25,.12,0));k.add('label',decal(.3,.075,'air'),P,M(0,.75,.281))
 if(detail){k.add('copper',TU([[.12,1.4,.06],[.2,1.3,.12],[.22,1.05,.2],[.1,.95,.27]],.01,16,6),P);k.add('chrome',CY(.04,.04,.03,16),P,M(.16,1.3,.18,0,Math.PI/2));k.add('label',decal(.07,.07,'gauge'),P,M(.16,1.3,.196))}
}
function drum(k,P,body){k.add(body,CY(.29,.29,.88,28),P,M(0,.44,0));for(const y of [.29,.59])k.add(body,TO(.292,.012,6,28),P,M(0,y,0,0,Math.PI/2));for(const y of [.005,.875])k.add('steel',TO(.288,.012,6,28),P,M(0,y,0,0,Math.PI/2));k.add('grey',CY(.03,.03,.02,10),P,M(.15,.885,0))}
function floorJack(k,P){
 k.add('red',RB(.3,.12,.72,.02),P,M(0,.11,0));for(const s of [-1,1]){k.add('black',CY(.055,.055,.04,16),P,M(s*.17,.055,-.26,0,0,Math.PI/2));k.add('black',CY(.04,.04,.03,12),P,M(s*.12,.04,.32,0,0,Math.PI/2))}
 k.add('red',BX(.1,.05,.5),P,M(0,.2,-.18,0,.28));k.add('black',CY(.065,.065,.03,18),P,M(0,.28,-.42));k.add('chrome',CY(.03,.03,.14,10),P,M(0,.18,.12,0,.6))
 k.add('red',CY(.017,.017,1.15,10),P,M(0,.55,.72,0,-.62));k.add('black',CY(.022,.022,.22,10),P,M(0,.98,1.05,0,-.62))
}
function jackStand(k,P){k.add('red',CY(.04,.13,.3,4),P,M(0,.15,0,Math.PI/4));k.add('chrome',CY(.022,.022,.22,10),P,M(0,.36,0));k.add('red',BX(.09,.035,.06),P,M(0,.48,0));k.add('red',BX(.15,.02,.03),P,M(.06,.24,.06,0,0,.4))}
function cableReel(k,P){for(const z of [-.15,.15])k.add('black',CY(.25,.25,.02,28),P,M(0,.27,z,0,Math.PI/2));k.add('black',CY(.12,.12,.3,20),P,M(0,.27,0,0,Math.PI/2));for(let i=0;i<5;i++)k.add('orange',TO(.16+(i%2)*.01,.016,6,26),P,M(0,.27,-.11+i*.055));k.add('steel',TU([[0,.27,-.22],[0,.7,-.2],[0,.72,0],[0,.7,.2],[0,.27,.22]],.012,12,6),P);for(const z of [-.18,.18])k.add('steel',BX(.4,.02,.04),P,M(0,.01,z))}
function wallReel(k,P,col){k.add(col,CY(.2,.2,.14,26),P,M(0,0,.09,0,Math.PI/2));k.add('black',CY(.12,.12,.15,20),P,M(0,0,.095,0,Math.PI/2));k.add('steel',BX(.3,.3,.02),P,M(0,0,.01));k.add(col==='yellow'?'rubber':'orange',TU([[0,-.2,.12],[.04,-.6,.14],[.0,-1.0,.13],[.08,-1.3,.12]],.011,16,6),P);k.add('chrome',CY(.016,.016,.08,8),P,M(.08,-1.36,.12))}
function extinguisher(k,P){k.add('red',CY(.085,.085,.46,20),P,M(0,.23,0));k.add('red',SP(.085,20,8,0,Math.PI/2),P,M(0,.46,0));k.add('black',BX(.05,.07,.05),P,M(0,.53,0));k.add('chrome',BX(.12,.012,.03),P,M(.02,.57,0,0,0,-.2));k.add('rubber',TU([[.03,.52,.03],[.1,.4,.06],[.1,.2,.08],[.07,.06,.09]],.01,12,6),P);k.add('steel',BX(.12,.08,.04),P,M(0,.3,-.1))}
function elecPanel(k,P){k.add('grey',BX(.6,.9,.2),P,M(0,0,.1));k.add('black',BX(.005,.86,.005),P,M(0,0,.202));k.add('grey',BX(.36,.5,.16),P,M(.55,.18,.08));k.add('label',decal(.12,.12,'volt'),P,M(-.15,.25,.201));for(const x of [-.2,0,.2,.55])k.add('alu',CY(.02,.02,2.6,8),P,M(x,1.75,.06))}
function cart(k,P){
 k.add('black',BX(.7,.03,.48),P,M(0,.22,0));k.add('black',BX(.7,.03,.48),P,M(0,.86,0));for(const x of [-.33,.33])for(const z of [-.22,.22]){k.add('steel',BX(.03,.86,.03),P,M(x,.55,z));k.add('rubber',CY(.04,.04,.03,12),P,M(x,.04,z,0,0,Math.PI/2))}
 k.add('steel',CY(.012,.012,.6,8),P,M(0,1.0,-.28,0,0,Math.PI/2))
 const L=mul(P,M(0,.875,.02));k.add('grey',BX(.36,.02,.25),L,M());const S=mul(L,M(0,.01,-.12,0,-.3));k.add('grey',BX(.36,.24,.012),S,M(0,.12,0));k.add('emis',decal(.33,.21,'laptop',EMS,[2048,1024]),S,M(0,.12,.0065))
 k.add('red',RB(.3,.26,.2,.02),P,M(-.12,.38,0));k.add('black',BX(.06,.06,.02),P,M(-.12,.4,.11));k.add('yellow',RB(.2,.2,.16,.02),P,M(.2,.34,0))
}
function poster(k,P,key){k.add('black',BX(.66,.94,.025),P,M());k.add('label',decal(.6,.88,key),P,M(0,0,.0135))}

// Wheel display rims: axle along +Z, outer face toward +Z, centre at origin, lip radius 0.256.
const RIMS=[
 {n:5,w0:.056,w1:.042,conc:.05,face:.085,mat:'rimGun',lip:'rimGun'},
 {n:5,split:.016,w0:.022,w1:.017,conc:.035,face:.082,mat:'rimSilver',lip:'rimSilver'},
 {n:10,cross:.42,w0:.013,w1:.011,conc:.02,face:.07,mat:'rimBronze',lip:'chrome'},
 {n:7,y:.17,w0:.045,w1:.017,conc:.05,face:.085,mat:'rimBlack',lip:'rimBlack'},
 {n:6,w0:.042,w1:.032,conc:.012,face:-.015,mat:'rimGun',lip:'chrome',dish:true},
 {n:6,w0:.05,w1:.028,twist:.05,conc:.065,face:.088,mat:'rimSilver',lip:'rimSilver'},
 {n:12,w0:.026,w1:.05,conc:.03,face:.082,mat:'rimWhite',lip:'rimWhite'},
 {n:5,split:.02,w0:.028,w1:.022,conc:.045,face:.084,mat:'carbon',lip:'rimBlack'}]
function rim(k,P,d,detail){
 const R=.256,face=d.face,rh=.078,rr=.222,seg=detail?48:28
 const barrel=LA([[.246,-.125],[.252,-.12],[.238,-.11],[.233,-.095],[.206,-.07],[.204,.04],[.226,.07],[.231,.09],[.236,.105]],seg)
 const lip=LA([[.236,.105],[.25,.112],[R,.118],[.254,.127],[.24,.129],[.228,.124],[.224,.115]],seg)
 const flange=LA([[.224,.115],[.222,face+.004],[.214,face-.012],[.206,face-.04]],seg)
 const X=M(0,0,0,0,Math.PI/2)
 k.add(d.mat==='carbon'?'rimBlack':d.mat,barrel,P,X);k.add(d.lip,lip,P,X);k.add(d.dish?'chrome':d.mat==='carbon'?'rimBlack':d.mat,flange,P,X)
 const hubPts=[[0,face+.016],[.033,face+.016],[.036,face+.011],[.05,face+.009],[.072,face+.002],[.085,face-.01],[.088,face-.05]]
 k.add(d.mat,LA(hubPts,seg),P,X)
 const spokeLen=rr-rh+.01,tilt=Math.atan2(d.conc,spokeLen),bev=detail?.004:0
 const spoke=(a,w0,w1,shift=0,zoff=0,len=spokeLen,r0=rh)=>{const s=new T.Shape();s.moveTo(-w0/2,0);s.lineTo(w0/2,0);s.lineTo(w1/2+shift,len);s.lineTo(-w1/2+shift,len);s.closePath()
  const g=EX(s,.026,bev,4);k.add(d.mat,g,P,mul(M(0,0,face+zoff,0,0,a-Math.PI/2),M(0,r0,0,0,-tilt),M(0,0,-.03)))}
 for(let i=0;i<d.n;i++){const a=i/d.n*TAU
  if(d.split){const off=d.split/2+d.w0/2;for(const s of [-1,1])spoke(a+s*off/((rh+rr)/2),d.w0,d.w1);continue}
  if(d.cross){spoke(a,d.w0,d.w1,d.cross*.1,0);spoke(a+Math.PI/d.n,d.w0,d.w1,-d.cross*.1,-.006);continue}
  if(d.y){spoke(a,d.w0,d.w0*.8,0,0,spokeLen*.45);for(const s of [-1,1])spoke(a,d.w1*1.2,d.w1,s*d.y*rr*.55,-.002,spokeLen,rh);continue}
  spoke(a,d.w0,d.w1,d.twist?d.twist:0)}
 if(detail){for(let i=0;i<5;i++){const a=i/5*TAU+.3;k.add('chrome',CY(.0095,.0095,.02,6),P,M(Math.cos(a)*.057,Math.sin(a)*.057,face+.02,0,Math.PI/2))}
  k.add('black',CY(.03,.03,.01,24),P,M(0,0,face+.02,0,Math.PI/2));k.add('label',decal(.054,.054,'cap'),P,M(0,0,face+.0255))
  if(d.dish)for(let i=0;i<30;i++){const a=i/30*TAU;k.add('chrome',CY(.0042,.0042,.008,6),P,M(Math.cos(a)*.232,Math.sin(a)*.232,.11,0,Math.PI/2))}}
}

// ------------------------------------------------------------------ scene assembly
export function buildGarage(renderer,opts={}){
 const q=Math.max(0,Math.min(2,Math.round(opts.quality??1))),detail=q>0,r=rng(9091)
 ANISO=Math.min(q===0?2:8,renderer.capabilities?.getMaxAnisotropy?.()||1)
 const fontsReady=loadFonts()
 const scene=new T.Scene();scene.name='R9 Garage'
 scene.background=new T.Color(0x08090b);scene.fog=new T.Fog(0x0b0c0e,22,60)
 const root=new T.Group();root.name='garage';scene.add(root)
 const textures=[],k=new Kit(),rk=new Kit(),ao=[],T_=t=>(textures.push(t),t)
 const seg=q===0?20:q===1?36:48,prof={},tp=[performance.now()],mark=n=>{const t=performance.now();prof[n]=Math.round(t-tp[0]);tp[0]=t}

 // ---------------- textures + materials
 const doorT=texDoor(),doorMap=T_(tex(doorT.map,{rep:true})),doorN=T_(tex(doorT.n,{srgb:false,rep:true}))
 const wallN=T_(tex(texWallPanel(),{srgb:false,rep:true})),fluteN=T_(tex(texFlute(),{srgb:false,rep:true,rx:2,ry:1}))
 const slat=texSlat(),slatMap=T_(tex(slat.map,{rep:true,rx:1/.762,ry:1/.762})),slatN=T_(tex(slat.n,{srgb:false,rep:true,rx:1/.762,ry:1/.762}))
 const diamondN=T_(tex(texDiamond(),{srgb:false,rep:true,rx:5,ry:5})),woodMap=T_(tex(texWood(r),{rep:true}))
 const carbonMap=T_(tex(texCarbon(),{rep:true,rx:24,ry:24})),tiMap=T_(tex(texTitanium())),rotorMap=T_(tex(texRotor(r))),boxMap=T_(tex(texCardboard(r)))
 const finsMap=T_(tex(texFins(),{rep:true,rx:6,ry:4})),ductN=T_(tex(texDuct(),{srgb:false,rep:true,rx:2,ry:30}))
 const tyre=texTyre(r),tyreMap=T_(tex(tyre.map,{rep:true,rx:2})),tyreN=T_(tex(tyre.n,{srgb:false,rep:true,rx:2}))
 const duskMap=T_(tex(texDusk(r))),softMap=T_(tex(texSoftbox())),scallopMap=T_(tex(texScallop(),{srgb:false}))
 const glowMap=T_(tex(texRadial(.0,1,256,2.2),{srgb:false})),contactMap=T_(tex(texContact(),{srgb:false}))
 const ttTex=texTurntable(r),ttMap=T_(tex(ttTex.map)),ttRough=T_(tex(ttTex.rough,{srgb:false}))
 const aoC=canvas(4,128),aoG=aoC.getContext('2d'),aoL=aoG.createLinearGradient(0,128,0,0);aoL.addColorStop(0,'#fff');aoL.addColorStop(.35,'#666');aoL.addColorStop(1,'#000');aoG.fillStyle=aoL;aoG.fillRect(0,0,4,128)
 const aoMap=T_(tex(aoC,{srgb:false}))
 const labelC=canvas(1024,1024),emC=canvas(2048,1024);drawLabels(labelC);drawEmissive(emC)
 const labelMap=T_(tex(labelC)),emMap=T_(tex(emC))
 const scrC=canvas(q===0?768:1280,q===0?432:720),scrG=scrC.getContext('2d');drawDyno(scrG,scrC.width,scrC.height,6.5)
 const scrMap=T_(tex(scrC))
 mark('textures')
 const std=o=>new T.MeshStandardMaterial(o),basic=(o,v=1)=>{const m=new T.MeshBasicMaterial(o);if(v!==1)m.color.multiplyScalar(v);return m}
 const N=(s=1)=>new T.Vector2(s,s)
 const mats={
  wall:std({color:0xa6a9ad,roughness:.6,metalness:.12,normalMap:wallN,normalScale:N(.55)}),
  wallDark:std({color:0x1e2023,roughness:.5,metalness:.25,normalMap:wallN,normalScale:N(.3)}),
  flute:std({color:0x141517,roughness:.42,metalness:.1,normalMap:fluteN,normalScale:N(1)}),
  deck:std({color:0x111214,roughness:.85,metalness:.3,normalMap:wallN,normalScale:N(1)}),
  steel:std({color:0x17181b,roughness:.5,metalness:.55}),
  grey:std({color:0x6b7076,roughness:.45,metalness:.5}),
  lift:std({color:0x1c1e22,roughness:.3,metalness:.4}),
  red:std({color:0xa3121a,roughness:.28,metalness:.3}),
  black:std({color:0x0c0d0f,roughness:.45,metalness:.2}),
  chrome:std({color:0xffffff,roughness:.07,metalness:1}),
  alu:std({color:0xc3c7cc,roughness:.3,metalness:1}),
  rubber:std({color:0x111112,roughness:.86,metalness:0}),
  tyre:std({color:0xffffff,map:tyreMap,normalMap:tyreN,normalScale:N(1.2),roughness:.8,side:T.DoubleSide}),
  wood:std({color:0xffffff,map:woodMap,roughness:.5}),
  slat:std({color:0xffffff,map:slatMap,normalMap:slatN,roughness:.45,metalness:.05}),
  door:std({color:0xd4d7da,map:doorMap,roughness:.36,metalness:.4,normalMap:doorN,normalScale:N(1)}),
  diamond:std({color:0xa9aeb4,roughness:.32,metalness:1,normalMap:diamondN,normalScale:N(1.2)}),
  yellow:std({color:0xe2a514,roughness:.42,metalness:.1}),
  orange:std({color:0xe2561a,roughness:.5}),
  blue:std({color:0x1b4c8e,roughness:.35,metalness:.35}),
  gold:std({color:0xd8aa4c,roughness:.24,metalness:1}),
  copper:std({color:0xc07a45,roughness:.3,metalness:1}),
  plastic:std({color:0xe6e3da,roughness:.55}),
  carbon:std({color:0xffffff,map:carbonMap,roughness:.22,metalness:.35}),
  ti:std({color:0xffffff,map:tiMap,roughness:.22,metalness:1}),
  rotor:std({color:0xffffff,map:rotorMap,roughness:.36,metalness:1}),
  cardboard:std({color:0xffffff,map:boxMap,roughness:.88}),
  fins:std({color:0xffffff,map:finsMap,roughness:.4,metalness:1}),
  duct:std({color:0xa2a7ad,roughness:.36,metalness:.9,normalMap:ductN,normalScale:N(.7)}),
  label:std({color:0xffffff,map:labelMap,roughness:.5,metalness:.05,alphaTest:.5}),
  rimGun:std({color:0x34373b,roughness:.28,metalness:.9,side:T.DoubleSide}),
  rimSilver:std({color:0xd2d6da,roughness:.18,metalness:1,side:T.DoubleSide}),
  rimBlack:std({color:0x0e0f10,roughness:.18,metalness:.5,side:T.DoubleSide}),
  rimBronze:std({color:0x8c6a36,roughness:.26,metalness:1,side:T.DoubleSide}),
  rimWhite:std({color:0xe8e8e6,roughness:.25,metalness:.1,side:T.DoubleSide}),
  glassExt:basic({color:0xffffff,map:duskMap,fog:false},1.25),
  led:basic({color:0xffffff},7),
  ledWarm:basic({color:0xffc890},4.5),
  ledCool:basic({color:0xdfe9ff},2.2),
  soft:basic({color:0xffffff,map:softMap},3.2),
  emis:basic({color:0xffffff,map:emMap,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false},2.4),
  scallop:basic({color:0xffc58a,alphaMap:null,map:scallopMap,transparent:true,blending:T.AdditiveBlending,depthWrite:false},.55),
  halo:basic({color:0x6fa8ff,map:glowMap,transparent:true,blending:T.AdditiveBlending,depthWrite:false},.35),
  aoWall:basic({color:0x000000,alphaMap:aoMap,transparent:true,depthWrite:false,opacity:.75}),
 }
 mats.chrome.side=T.DoubleSide;mats.ti.side=T.DoubleSide
 if(q===2){mats.carbon=new T.MeshPhysicalMaterial({color:0xffffff,map:carbonMap,roughness:.35,metalness:.2,clearcoat:1,clearcoatRoughness:.05});mats.red.dispose();mats.red=new T.MeshPhysicalMaterial({color:0xa3121a,roughness:.32,metalness:.25,clearcoat:.8,clearcoatRoughness:.08})}

 // ---------------- building shell
 // floor is built after the props (baked AO); walls:
 const wallPanel=(x,y,z,w,h,ry,key='wall')=>{const g=PL(w,h,[0,0,w,h]);k.add(key,g,M(x,y,z,ry))}
 // side walls (x = ±RX): dark wainscot to 1.2 m, light panels above, clerestory window band 4.3–5.0 m
 for(const s of [-1,1]){const ry=-s*Math.PI/2,x=s*RX
  wallPanel(x,.6,0,2*RZ,1.2,ry,'wallDark');wallPanel(x,2.75,0,2*RZ,3.1,ry);wallPanel(x,5.7,0,2*RZ,1.4,ry)
  k.add('glassExt',PL(2*RZ,.72,[0,.2,1,.95]),M(x-s*.01,4.66,0,ry))
  for(let z=-RZ;z<=RZ+.01;z+=1.9)k.add('steel',BX(.08,.78,.08),M(x-s*.04,4.66,z))
  k.add('steel',BX(.1,.06,2*RZ),M(x-s*.05,4.29,0));k.add('steel',BX(.1,.06,2*RZ),M(x-s*.05,5.03,0))
  for(const z of [-8,-4,0,4,8]){k.add('steel',BX(.16,RH,.32),M(x-s*.08,RH/2,z));k.add('steel',BX(.3,RH,.02),M(x-s*.16,RH/2,z-.15));k.add('steel',BX(.3,RH,.02),M(x-s*.16,RH/2,z+.15))}
  k.add('alu',BX(.02,.1,2*RZ),M(x-s*.01,.05,0))
 }
 // feature wall (+Z): black fluted panels
 k.add('flute',PL(2*RX,RH,[0,0,2*RX,RH]),M(0,RH/2,RZ,Math.PI))
 // door wall (-Z): two roll-up doors with window rows
 const doorW=4.2,doorH=4.4
 for(const [x0,x1] of [[-RX,-5.6],[-1.4,1.4],[5.6,RX]]){const w=x1-x0,cx=(x0+x1)/2;wallPanel(cx,.6,-RZ,w,1.2,0,'wallDark');wallPanel(cx,3.8,-RZ,w,5.2,0)}
 for(const cx of [-3.5,3.5]){
  wallPanel(cx,(doorH+.3+RH)/2,-RZ,doorW+.4,RH-doorH-.3,0)
  const D=M(cx,0,-RZ+.06)
  k.add('door',PLR(doorW,2.15),D,M(0,1.075,0));k.add('door',PLR(doorW,1.75),D,M(0,3.525,0));k.add('door',PLR(doorW,.5),D,M(0,2.4,-.005))
  for(let i=0;i<8;i++){const wx=-doorW/2+.26+i*(doorW-.52)/7;k.add('glassExt',PL(.4,.26,[(cx+wx-.2+RX)/(2*RX),.3,(cx+wx+.2+RX)/(2*RX),.62]),D,M(wx,2.4,.002));k.add('black',BX(.44,.3,.01),D,M(wx,2.4,-.004))}
  k.add('black',BX(doorW,.04,.03),D,M(0,.02,.01));for(const s of [-1,1])k.add('steel',BX(.14,doorH+.2,.12),D,M(s*(doorW/2+.07),(doorH+.2)/2,0))
  k.add('steel',RB(doorW+.5,.55,.6,.05),D,M(0,doorH+.42,.25));if(detail){k.add('chrome',BX(.16,.03,.04),D,M(0,.9,.03));k.add('grey',RB(.5,.3,.4,.03),M(cx+2.6,4.9,-RZ+.25))}
 }
 // ceiling deck, trusses, purlins
 k.add('deck',PL(2*RX,2*RZ),M(0,RH,0,0,Math.PI/2))
 for(const z of [-8,-4,0,4,8]){k.add('steel',BX(2*RX,.46,.014),M(0,5.95,z));k.add('steel',BX(2*RX,.018,.2),M(0,5.73,z));k.add('steel',BX(2*RX,.018,.2),M(0,6.17,z))}
 for(let x=-9;x<=9;x+=3)k.add('steel',BX(.08,.18,2*RZ),M(x,6.28,0))
 // ducting + sprinkler main
 k.add('duct',CY(.28,.28,2*RZ-.2,q?32:16,true),M(-4.2,5.55,0,0,Math.PI/2))
 if(detail){for(const z of [-6,-2,2,6]){k.add('steel',CY(.006,.006,.7,4),M(-4.2,6.0,z));k.add('duct',CY(.12,.2,.14,20),M(-4.2,5.2,z));k.add('black',CY(.12,.12,.01,20),M(-4.2,5.13,z))}
  k.add('red',CY(.04,.04,2*RZ,10),M(1.2,6.1,0,0,Math.PI/2));for(let z=-8;z<=8;z+=3.2)k.add('chrome',CY(.012,.02,.08,8),M(1.2,6.02,z))}
 // linear LED rows (long fixtures, suspended)
 for(const x of [-8.2,-5.4,-2.7,2.7,5.4,8.2])for(let i=0;i<7;i++){const z=-8.4+i*2.4+1.2
  k.add('steel',BX(.09,.07,2.36),M(x,5.3,z));k.add('led',BX(.06,.02,2.3),M(x,5.258,z));if(detail)for(const dz of [-1,1])k.add('steel',CY(.004,.004,.9,4),M(x,5.78,z+dz*.9))}
 // soft box over the display bay
 {const sw=3.6,sl=6.2,y=4.9
  k.add('soft',PL(sw-.16,sl-.16,[0,0,1,1]),M(0,y-.03,0,0,Math.PI/2))
  for(const s of [-1,1]){k.add('steel',BX(.1,.18,sl),M(s*sw/2,y,0));k.add('steel',BX(sw,.18,.1),M(0,y,s*sl/2));k.add('led',BX(.025,.02,sl-.2),M(s*(sw/2-.08),y-.1,0));k.add('led',BX(sw-.2,.02,.025),M(0,y-.1,s*(sl/2-.08)))}
  k.add('steel',BX(sw,.04,sl),M(0,y+.1,0));for(const [sx,sz] of [[-1,-1],[1,-1],[-1,1],[1,1]])k.add('steel',CY(.005,.005,1.3,4),M(sx*(sw/2-.1),y+.75,sz*(sl/2-.1)))}
 // wall washers (warm light pools) + their fixtures on the side walls
 for(const s of [-1,1])for(const z of [-6.8,-2.3,2.3,6.8]){const x=s*(RX-.012)
  k.add('scallop',PL(2.2,3.3,[0,0,1,1]),M(x,3.35,z,-s*Math.PI/2));k.add('steel',CY(.07,.07,.12,14),M(x-s*.12,5.08,z));k.add('ledWarm',CY(.05,.05,.01,14),M(x-s*.12,5.015,z))}
 for(const x of [0,-8.3,8.3]){k.add('scallop',PL(2.0,3.1,[0,0,1,1]),M(x,3.3,-RZ+.012));k.add('steel',CY(.07,.07,.12,14),M(x,5.08,-RZ+.12));k.add('ledWarm',CY(.05,.05,.01,14),M(x,5.015,-RZ+.12))}
 // AO strips where walls meet the floor
 for(const s of [-1,1]){k.add('aoWall',PL(2*RZ,.7,[0,0,1,1]),M(s*(RX-.006),.35,0,-s*Math.PI/2))}
 k.add('aoWall',PL(2*RX,.7,[0,0,1,1]),M(0,.35,RZ-.006,Math.PI));k.add('aoWall',PL(2*RX,.7,[0,0,1,1]),M(0,.35,-RZ+.07))

 // ---------------- feature wall dressing (+Z)
 const F=M(0,0,RZ,Math.PI) // local +Z points into the room, local x points to world -x
 // screen
 const scrW=4.6,scrH=scrW*9/16
 k.add('black',RB(scrW+.12,scrH+.12,.08,.02),F,M(0,2.78,.05))
 const screen=new T.Mesh(new T.PlaneGeometry(scrW,scrH),basic({color:0xffffff,map:scrMap,toneMapped:true},1.35));screen.name='dynoScreen'
 screen.position.set(0,2.78,RZ-.095);screen.rotation.y=Math.PI;root.add(screen)
 screen.userData={canvas:scrC,ctx:scrG,texture:scrMap,auto:true,draw:fn=>{fn(scrG,scrC.width,scrC.height);scrMap.needsUpdate=true}}
 k.add('halo',PL(scrW+2.4,scrH+1.8,[0,0,1,1]),F,M(0,2.78,.004))
 // sign
 k.add('black',BX(6.4,1.25,.06),F,M(0,4.78,.03));k.add('emis',decal(6.1,6.1*560/2048,'sign',EMS,[2048,1024]),F,M(0,4.78,.065))
 // credenza with hero parts
 const C=mul(F,M(0,0,.42))
 k.add('lift',RB(3.6,.66,.56,.02),C,M(0,.4,0));k.add('alu',BX(3.62,.03,.58),C,M(0,.745,0));k.add('ledWarm',BX(3.4,.012,.02),C,M(0,.06,.25));for(let i=0;i<3;i++)k.add('black',BX(.004,.6,.005),C,M(-.6+i*.6,.4,.282))
 turbo(k,mul(C,M(-1.25,.89,0,.5)));brakeKit(k,mul(C,M(-.2,.95,0,.25)),'red');k.add('steel',BX(.3,.02,.18),C,M(-.2,.77,0));coilover(k,mul(C,M(.55,.76,0)),'red');coilover(k,mul(C,M(.72,.76,.05)),'red');exhaustTips(k,mul(C,M(1.3,.82,0,.5)))
 // wheel display boards with rims
 const wheelSlots=[],rimGroup=new T.Group();rimGroup.name='displayRims'
 let ri=0
 for(const side of [-1,1]){
  const bx=side*5.2,B=mul(F,M(bx,0,0))
  k.add('wallDark',BX(3.3,3.15,.05),B,M(0,2.3,.03));k.add('alu',BX(3.36,.04,.07),B,M(0,3.9,.04));k.add('alu',BX(3.36,.04,.07),B,M(0,.7,.04))
  k.add('ledWarm',BX(3.2,.015,.02),B,M(0,3.86,.07));k.add('ledWarm',BX(3.2,.015,.02),B,M(0,.74,.07))
  k.add('label',decal(1.6,.3,'wordmark'),B,M(0,.96,.056))
  for(const [ox,oy] of [[-.82,1.55],[.82,1.55],[-.82,3.05],[.82,3.05]]){
   const d=RIMS[ri%RIMS.length],slotM=mul(B,M(ox,oy,.27)),pos=new T.Vector3().setFromMatrixPosition(slotM)
   rim(rk,slotM,d,detail);k.add('chrome',CY(.02,.02,.16,10),B,M(ox,oy,.13,0,Math.PI/2))
   const quat=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(slotM)).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-Math.PI/2))
   const obj=new T.Group();obj.name='wheelSlot'+ri;obj.position.copy(pos);obj.quaternion.copy(quat);root.add(obj)
   wheelSlots.push({position:pos,rotation:new T.Euler().setFromQuaternion(quat),quaternion:quat,normal:new T.Vector3(0,0,-1),radius:.256,design:ri,object:obj});ri++
  }
 }
 // parts shelving in both corners + wall pieces above
 shelving(k,mul(F,M(-9.05,0,.32)),r,detail,false);shelving(k,mul(F,M(9.05,0,.32)),r,detail,true)
 carbonWing(k,mul(F,M(9.05,3.35,.12)));exhaustSystem(k,mul(F,M(-9.15,3.15,.14)))
 ao.push([0,RZ-.42,3.8,.75,0,.6,.2],[-9.05,RZ-.32,3.2,.8,0,.55,.2],[9.05,RZ-.32,3.2,.8,0,.55,.2])
 k.add('emis',decal(.9,.4,'exit',EMS,[2048,1024]),M(0,5.0,-RZ+.03))

 // ---------------- left bay (-X): two-post lift, bench, tool wall, chests
 twoPostLift(k,M(LIFT2[0],0,LIFT2[1]),detail);ao.push([LIFT2[0]-1.7,LIFT2[1],.7,.6,0,.6,.15],[LIFT2[0]+1.7,LIFT2[1],.7,.6,0,.6,.15])
 const LW=(z)=>M(-RX+.02,0,z,Math.PI/2) // against left wall, facing +x
 workbench(k,mul(LW(-4.1),M(0,0,.4)),r,detail);ao.push([-10.6,-4.1,.9,2.8,0,.6,.15])
 slatwall(k,mul(LW(-4.1),M(0,1.85,.012)),r,detail)
 toolChest(k,mul(LW(-1.0),M(0,0,.32)),{w:1.36,top:.52,detail});ao.push([-10.66,-1.0,.75,1.5,0,.65,.14])
 toolChest(k,mul(LW(.6),M(0,0,.32)),{w:1.1,h:.95,body:'black',drawers:[.08,.08,.1,.12,.16,.2],detail,label:false});ao.push([-10.66,.6,.75,1.2,0,.65,.14])
 k.add('label',decal(1.4,.7,'bay1'),LW(LIFT2[1]),M(0,3.55,.01));k.add('label',decal(.6,.3,'caution'),LW(1.9),M(0,1.7,.01))
 if(detail){poster(k,mul(LW(3.0),M(0,2.3,.02)),'poster1');poster(k,mul(LW(4.2),M(0,2.3,.02)),'poster2');k.add('black',BX(2.9,1.45,.04),LW(6.6),M(0,2.7,.02));k.add('emis',decal(2.6,1.18,'neon',EMS,[2048,1024]),LW(6.6),M(0,2.7,.045));k.add('label',decal(.25,.25,'eyes'),LW(-5.95),M(0,2.0,.02))}
 drum(k,M(-10.35,.15,-8.6),'blue');drum(k,M(-9.65,.15,-8.75),'black');k.add('yellow',BX(1.4,.15,.75),M(-10.0,.075,-8.68));ao.push([-10.0,-8.68,1.6,.9,0,.6,.15])
 if(detail){floorJack(k,M(-6.1,0,2.3,.25));for(let i=0;i<4;i++)jackStand(k,M(-8.3+(i%2)*.42,0,2.0+(i>>1)*.42,i*.4));ao.push([-6.1,2.3,.5,.9,.25,.4,.12],[-8.1,2.2,.9,.9,0,.35,.12])}
 k.add('lift',RB(.5,.36,.42,.03),M(-10.55,1.05,-6.2));k.add('label',decal(.25,.25,'fire'),M(-RX+.02,1.9,-6.9,Math.PI/2));extinguisher(k,M(-RX+.12,.55,-6.9,Math.PI/2))

 // ---------------- right bay (+X): four-post lift, tyre rack, compressor, services
 fourPostLift(k,M(LIFT4[0],0,LIFT4[1]),detail);for(const sx of [-1,1])for(const sz of [-1,1])ao.push([LIFT4[0]+sx*1.55,LIFT4[1]+sz*2.95,.45,.45,0,.6,.12])
 const RW=z=>M(RX-.02,0,z,-Math.PI/2)
 tyreRack(k,mul(RW(4.6),M(0,0,.3)),r,detail,seg);ao.push([10.68,4.6,.7,5.2,0,.6,.15])
 tyreStack(k,M(9.7,0,1.25),4,seg,r);tyreStack(k,M(9.0,0,1.05),3,seg,r);ao.push([9.7,1.25,.75,.75,0,.6,.12],[9.0,1.05,.75,.75,0,.6,.12])
 if(detail){elecPanel(k,mul(RW(-1.9),M(0,1.6,0)));wallReel(k,mul(RW(-.3),M(0,2.9,0)),'yellow');wallReel(k,mul(RW(.5),M(0,2.9,0)),'black');k.add('label',decal(.6,.3,'staff'),RW(-3.1),M(0,1.8,.01));poster(k,mul(RW(-5.5),M(0,2.4,.02)),'poster2')}
 extinguisher(k,mul(RW(-3.9),M(0,.55,.1)));k.add('label',decal(.25,.25,'fire'),RW(-3.9),M(0,1.9,.01))
 compressor(k,M(10.25,0,-8.6,-.6),detail);ao.push([10.25,-8.6,.8,.8,0,.65,.15])
 k.add('label',decal(1.4,.7,'bay2'),RW(-1.3),M(0,3.55,.01))
 toolChest(k,mul(RW(-6.6),M(0,0,.32)),{w:1.36,top:.5,detail});ao.push([10.66,-6.6,.75,1.5,0,.65,.14])
 if(detail){cableReel(k,M(5.3,0,-7.6,.4));ao.push([5.3,-7.6,.6,.6,0,.45,.12])}
 // door wall centre: diagnostics cart
 cart(k,M(0,0,-RZ+.6));ao.push([0,-RZ+.6,.8,.6,0,.5,.12])
 if(detail){k.add('emis',decal(.7,.33,'clock',EMS,[2048,1024]),M(0,3.7,-RZ+.02));k.add('label',decal(.25,.25,'nosmoke'),M(-.9,2.0,-RZ+.02))}

 // floor graphics (painted decals, readable from the front shot)
 k.add('label',decal(2.0,1.0,'floorlogo'),M(0,.0015,-3.88,Math.PI,-Math.PI/2))
 k.add('label',decal(1.2,.6,'n01'),M(LIFT2[0],.0015,LIFT2[1]-3.1,Math.PI,-Math.PI/2));k.add('label',decal(1.2,.6,'n02'),M(LIFT4[0],.0015,LIFT4[1]-3.6,Math.PI,-Math.PI/2))
 mark('props')
 // ---------------- floor (needs AO list)
 const fl=floorTextures(q,ao,r);mark('floorLayout');const det=floorDetail(q,r);mark('floorDetail');textures.push(fl.map,fl.rough,det.data,det.n)
 det.n.repeat.set(RX,RZ) // 2 m tiles over a 22 x 19 m plane
 const floorMat=std({color:0xffffff,map:fl.map,roughnessMap:fl.rough,roughness:1,metalness:0,normalMap:det.n,normalScale:N(.35)})
 floorMat.map.anisotropy=ANISO
 const refl={enabled:false,uniforms:{tDetail:{value:det.data},tRefl:{value:null},reflMatrix:{value:new T.Matrix4()},reflMix:{value:0},tContact:{value:contactMap},contactMatrix:{value:new T.Matrix4()},contactStrength:{value:.88}}}
 const patch=(mat,useDetail)=>{mat.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,refl.uniforms)
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vR9W;').replace('#include <project_vertex>','#include <project_vertex>\nvR9W=(modelMatrix*vec4(transformed,1.0)).xyz;')
  let f=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D tDetail;uniform sampler2D tRefl;uniform mat4 reflMatrix;uniform float reflMix;uniform sampler2D tContact;uniform mat4 contactMatrix;uniform float contactStrength;varying vec3 vR9W;')
  if(useDetail)f=f.replace('#include <map_fragment>','#include <map_fragment>\nvec4 r9d=texture2D(tDetail,vNormalMapUv);float r9m=texture2D(roughnessMap,vRoughnessMapUv).b;diffuseColor.rgb*=mix(1.0,0.72+0.56*r9d.r,r9m);')
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*mix(1.0,0.65+0.7*r9d.g,r9m),0.05,1.0);')
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize(mix(nonPerturbedNormal,normal,0.25+0.75*r9m));')
  f=f.replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>
  if(reflMix>0.0){vec4 rp=reflMatrix*vec4(vR9W,1.0);vec2 ruv=rp.xy/rp.w;
   #ifdef USE_NORMALMAP
   ruv+=(normal.xy-nonPerturbedNormal.xy)*0.05;
   #endif
   float lod=clamp(roughnessFactor*11.0-0.6,0.0,7.0);vec3 rc=textureLod(tRefl,ruv,lod).rgb;
   float edge=smoothstep(0.0,0.04,ruv.x)*(1.0-smoothstep(0.96,1.0,ruv.x))*smoothstep(0.0,0.04,ruv.y)*(1.0-smoothstep(0.96,1.0,ruv.y));
   radiance=mix(radiance,rc,reflMix*edge);}`)
  f=f.replace('#include <aomap_fragment>',`#include <aomap_fragment>
  {vec2 cuv=(contactMatrix*vec4(vR9W,1.0)).xy;float cs=(cuv.x>0.0&&cuv.x<1.0&&cuv.y>0.0&&cuv.y<1.0)?texture2D(tContact,cuv).g*contactStrength:0.0;float occ=1.0-cs;
   reflectedLight.indirectDiffuse*=occ;reflectedLight.directDiffuse*=mix(1.0,occ,0.55);reflectedLight.indirectSpecular*=mix(1.0,occ,0.45);}`)
  sh.fragmentShader=f}
  mat.customProgramCacheKey=()=>'r9floor'+(useDetail?1:0)}
 patch(floorMat,true)
 const floor=new T.Mesh(new T.PlaneGeometry(2*RX,2*RZ),floorMat);floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;floor.name='floor';root.add(floor)

 // ---------------- merge static geometry
 const meshes=k.build(mats,root,{cast:new Set(q===2?['lift','red','black','steel','chrome','grey','tyre','alu']:[])})
 const rimMeshes=rk.build(mats,rimGroup);root.add(rimGroup)
 if(meshes.emis)meshes.emis.renderOrder=3
 mark('merge')

 // ---------------- turntable
 const R0=3.0,turntable=new T.Group();turntable.name='turntable';turntable.position.y=TT_H;scene.add(turntable)
 const ttMat=std({color:0xffffff,map:ttMap,roughnessMap:ttRough,roughness:1,metalness:.55});patch(ttMat,false)
 const disc=new T.Mesh(new T.CylinderGeometry(R0-.03,R0-.03,TT_H,q?128:64,1),ttMat);disc.position.y=-TT_H/2;disc.receiveShadow=true
 const bevel=new T.Mesh(LA([[R0-.034,0],[R0-.012,-.004],[R0,-TT_H+.003],[R0+.002,-TT_H]],q?128:64),mats.chrome);bevel.receiveShadow=true
 // contact shadow: a locator (rotates with the car) whose inverse matrix maps world xz to the contact texture
 const contact=new T.Object3D();contact.rotation.x=-Math.PI/2;contact.name='contactShadow'
 const _cm=new T.Matrix4().makeTranslation(.5,.5,0)
 const syncContact=()=>{contact.updateWorldMatrix(true,false);refl.uniforms.contactMatrix.value.copy(contact.matrixWorld).invert().premultiply(_cm)}
 const ttVisual=new T.Group();ttVisual.add(disc,bevel);turntable.add(ttVisual,contact)
 const ring=new T.Group();ring.name='turntableRing';root.add(ring)
 const ringLed=new T.Mesh(new T.RingGeometry(R0+.008,R0+.032,q?160:80),mats.ledCool);ringLed.rotation.x=-Math.PI/2;ringLed.position.y=.0035
 const trim=new T.Mesh(LA([[R0+.034,.0],[R0+.036,.012],[R0+.09,.012],[R0+.1,0]],q?128:64),mats.alu);trim.receiveShadow=true
 const glowMat=basic({color:0x9fc1ff,map:glowMap,transparent:true,blending:T.AdditiveBlending,depthWrite:false},.07)
 const glow=new T.Mesh(new T.RingGeometry(R0+.09,R0+.55,q?96:48,1),glowMat);glow.rotation.x=-Math.PI/2;glow.position.y=.004
 {const uv=glow.geometry.attributes.uv,p=glow.geometry.attributes.position;for(let i=0;i<uv.count;i++){const rr=Math.hypot(p.getX(i),p.getY(i)),t=(rr-(R0+.09))/.46;uv.setXY(i,.5+.5*t,.5)}}
 ring.add(ringLed,trim,glow)

 // ---------------- lights
 const lights=new T.Group();lights.name='garageLights';scene.add(lights)
 const hemi=new T.HemisphereLight(0xdde6f2,0x2a2622,q===0?.9:.3);lights.add(hemi)
 const key=new T.SpotLight(0xfff4e8,q===0?520:440,0,.66,.9,1.5);key.position.set(0,6.1,.2);key.target.position.set(0,0,0);lights.add(key,key.target)
 if(q>0){renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;key.castShadow=true;key.shadow.mapSize.set(q===2?2048:1024,q===2?2048:1024);key.shadow.camera.near=2.5;key.shadow.camera.far=9;key.shadow.bias=-.00015;key.shadow.normalBias=.025}
 const spot=(x,y,z,tx,ty,tz,c,i,a,p=.75)=>{const s=new T.SpotLight(c,i,0,a,p,1.6);s.position.set(x,y,z);s.target.position.set(tx,ty,tz);lights.add(s,s.target);return s}
 if(q>0){spot(-5.2,5.1,7.0,-5.2,2.1,RZ,0xffd2a6,95,.42);spot(5.2,5.1,7.0,5.2,2.1,RZ,0xffd2a6,95,.42);spot(0,5.2,7.2,0,.9,RZ-.4,0xffd9b0,70,.32)
  spot(LIFT2[0],5.2,LIFT2[1],LIFT2[0],0,LIFT2[1],0xeef3ff,150,.8,.9);spot(LIFT4[0],5.2,LIFT4[1],LIFT4[0],0,LIFT4[1],0xeef3ff,150,.8,.9)}
 if(q===2){spot(-9.05,5.0,6.6,-9.05,1,RZ,0xffd6ad,70,.45);spot(9.05,5.0,6.6,9.05,1,RZ,0xffd6ad,70,.45)}
 if(q===0){const d=new T.DirectionalLight(0xffffff,.8);d.position.set(3,5,-4);lights.add(d)}

 // ---------------- image-based lighting: PMREM of the garage itself (two bounces)
 const pm=new T.PMREMGenerator(renderer)
 let envRT=null
 let contactLevel=.88
 const setContactShadow=(v=.88)=>{contactLevel=Math.max(0,Math.min(1,+v||0));refl.uniforms.contactStrength.value=contactLevel}
 const genEnv=()=>{root.position.y=-.85;lights.position.y=-.85;turntable.position.y=TT_H-.85;refl.uniforms.contactStrength.value=0
  const prev=envRT;envRT=pm.fromScene(scene,0,.1,60);scene.environment=envRT.texture;prev?.dispose()
  root.position.y=0;lights.position.y=0;turntable.position.y=TT_H;refl.uniforms.contactStrength.value=contactLevel}
 genEnv();if(q>0)genEnv()
 mark('pmrem')
 scene.environmentIntensity=1

 // ---------------- planar floor reflection (quality 2)
 let reflRT=null
 const virt=new T.PerspectiveCamera(),plane=new T.Plane(),clip=new T.Vector4(),qv=new T.Vector4(),camPos=new T.Vector3(),size=new T.Vector2()
 let lastFrame=-1,busy=false
 function renderReflection(rend,scn,cam){
  if(!refl.enabled||busy||scn.overrideMaterial||!cam.isPerspectiveCamera)return
  if(rend.info.render.frame===lastFrame)return
  camPos.setFromMatrixPosition(cam.matrixWorld);if(camPos.y<=TT_H+.01)return
  rend.getDrawingBufferSize(size);const w=Math.max(2,size.x*.5|0),h=Math.max(2,size.y*.5|0)
  if(!reflRT||reflRT.width!==w||reflRT.height!==h){reflRT?.dispose();reflRT=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,samples:0});refl.uniforms.tRefl.value=reflRT.texture}
  const Y=TT_H
  // mirror the camera position/direction/up across the plane y=Y (keeps a right-handed camera)
  const p=new T.Vector3().setFromMatrixPosition(cam.matrixWorld),dir=new T.Vector3(0,0,-1).transformDirection(cam.matrixWorld),up=new T.Vector3(0,1,0).transformDirection(cam.matrixWorld)
  p.y=2*Y-p.y;dir.y=-dir.y;up.y=-up.y
  virt.position.copy(p);virt.up.copy(up);virt.lookAt(p.clone().add(dir));virt.updateMatrixWorld()
  virt.projectionMatrix.copy(cam.projectionMatrix);virt.layers.mask=cam.layers.mask
  refl.uniforms.reflMatrix.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(virt.projectionMatrix).multiply(virt.matrixWorldInverse)
  plane.set(new T.Vector3(0,1,0),-Y).applyMatrix4(virt.matrixWorldInverse);clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
  const pr=virt.projectionMatrix.elements
  qv.set((Math.sign(clip.x)+pr[8])/pr[0],(Math.sign(clip.y)+pr[9])/pr[5],-1,(1+pr[10])/pr[14]);clip.multiplyScalar(2/clip.dot(qv))
  pr[2]=clip.x;pr[6]=clip.y;pr[10]=clip.z+1-.003;pr[14]=clip.w
  busy=true;floor.visible=false;ttVisual.visible=false;glow.visible=false
  const prevRT=rend.getRenderTarget(),prevXR=rend.xr.enabled,prevSh=rend.shadowMap.autoUpdate
  rend.xr.enabled=false;rend.shadowMap.autoUpdate=false;rend.setRenderTarget(reflRT);rend.state.buffers.depth.setMask(true);if(rend.autoClear===false)rend.clear();rend.render(scn,virt)
  rend.setRenderTarget(prevRT);rend.xr.enabled=prevXR;rend.shadowMap.autoUpdate=prevSh
  floor.visible=true;ttVisual.visible=true;glow.visible=true;busy=false;lastFrame=rend.info.render.frame
 }
 floor.onBeforeRender=renderReflection;disc.onBeforeRender=renderReflection
 const setReflection=on=>{refl.enabled=!!on;refl.uniforms.reflMix.value=on?.75:0;floorMat.envMapIntensity=1;if(!on){reflRT?.dispose();reflRT=null;refl.uniforms.tRefl.value=null}}
 if(opts.reflection??q===2)setReflection(true)

 // ---------------- car size, shots, keep-out box
 const shots={},keepOut={min:new T.Vector3(),max:new T.Vector3()},car={L:4.8,W:2.0,H:1.3}
 function setCarSize(L=4.8,W=2.0,H=1.3){
  car.L=L;car.W=W;car.H=H
  const R=Math.min(3.6,Math.max(2.4,L/2+.5)),s=R/R0
  ttVisual.scale.set(s,1,s);ring.scale.set(s,1,s)
  contact.scale.set(W+.75,L+.8,1);syncContact()
  keepOut.min.set(-W/2-.12,-1,-L/2-.12);keepOut.max.set(W/2+.12,H+TT_H+.1,L/2+.12)
  const k=L/4.8,y=TT_H,wz=-.29*L,wx=-(W/2-.15),wy=.34+y
  const S=(name,pos,target,fov)=>{shots[name]=Object.assign(shots[name]||{},{pos,target,fov})}
  S('overview',[-4.7*k,1.85,-5.6*k],[0,.5,.15*k],38)
  S('front',[0,.95,-6.9*k],[0,.58,0],34)
  S('rear',[0,1.05,6.9*k],[0,.6,0],34)
  S('side',[-7.2*k,.95,0],[0,.55,0],34)
  S('wheel',[wx-1.72,.62,wz-1.12],[wx,wy,wz],30)
  S('interior',[-(W/2+.72),1.22,-.06*L],[.15,.84,-.1*L],42)
  S('top',[.35,4.25,0],[0,.25,0],Math.min(70,58*Math.max(1,L/4.8)))
  S('engine',[0,1.95,-.84*L],[0,.8,-.27*L],34)
  S('exhaust',[.95,.5,.48*L+1.75],[0,.42,.47*L],30)
  S('spoiler',[2.5,2.25,.5*L+2.6],[0,H*.8,.4*L],32)
  S('underglow',[-4.6*k,.24,-2.4*k],[0,.14,.15],40)
  S('dyno',[2.7,1.6,-6.6*k],[-.5,1.75,6.0],40)
 }
 setCarSize()

 // ---------------- runtime
 let ttOn=false,ttSpeed=0,scrT=6.5,scrAcc=0
 function update(dt=1/60,t=0){
  dt=Math.min(.1,Math.max(0,dt))
  ttSpeed+=((ttOn?.16:0)-ttSpeed)*(1-Math.exp(-dt*1.6));turntable.rotation.y=(turntable.rotation.y+ttSpeed*dt)%TAU;syncContact()
  if(screen.userData.auto){scrT+=dt;scrAcc+=dt;if(scrAcc>.1){scrAcc=0;drawDyno(scrG,scrC.width,scrC.height,scrT);scrMap.needsUpdate=true}}
 }
 const redrawText=()=>{drawLabels(labelC);labelMap.needsUpdate=true;drawEmissive(emC);emMap.needsUpdate=true;if(screen.userData.auto){drawDyno(scrG,scrC.width,scrC.height,scrT);scrMap.needsUpdate=true}
  boxMap.image=texCardboard(rng(4));boxMap.needsUpdate=true;const ty=texTyre(rng(3));tyreMap.image=ty.map;tyreMap.needsUpdate=true}
 let disposed=false
 fontsReady.then(ok=>{if(ok&&!disposed)redrawText()})
 function dispose(){
  disposed=true;floor.onBeforeRender=disc.onBeforeRender=()=>{}
  scene.traverse(o=>{if(o.geometry)o.geometry.dispose();const m=o.material;if(m)(Array.isArray(m)?m:[m]).forEach(x=>x.dispose())})
  Object.values(mats).forEach(m=>m.dispose());textures.forEach(t=>t.dispose());envRT?.dispose();pm.dispose();reflRT?.dispose()
  scene.environment=null;if(LAST===api)LAST=null
 }
 const api={scene,root,turntable,update,setTurntable:on=>{ttOn=!!on},shots,setCarSize,dispose,wheelSlots,rims:rimGroup,setRimsVisible:v=>{rimGroup.visible=!!v},
  screen,lights,keepOut,bounds:GARAGE_BOUNDS,quality:q,setReflection,setContactShadow,contactShadow:contact,
  get carSize(){return {...car}},buildTimes:prof,stats:()=>{let tris=0,meshesN=0;scene.traverse(o=>{if(o.isMesh&&o.visible){meshesN++;const g=o.geometry;tris+=(g.index?g.index.count:g.attributes.position.count)/3}});return {meshes:meshesN,triangles:Math.round(tris)}}}
 LAST=api
 return api
}

// ------------------------------------------------------------------ camera rig
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2
const wrapA=a=>Math.atan2(Math.sin(a),Math.cos(a))
const Y_AXIS=new T.Vector3(0,1,0)
export class CameraRig{
 constructor(camera,domElement,garage=LAST){
  this.camera=camera;this.el=domElement;this.garage=garage
  this.target=new T.Vector3(0,.55,0);this.anchor=this.target.clone()
  this.yaw=Math.PI+.7;this.pitch=.22;this.dist=7.4;this.fov=camera.fov||38
  this.goal={yaw:this.yaw,pitch:this.pitch,dist:this.dist,target:this.target.clone(),fov:this.fov}
  this.vel={yaw:0,pitch:0};this.limits={minDist:1.3,maxDist:11.5,minPitch:-.1,maxPitch:1.48};this.panRadius=1.8
  this.bounds=garage?.bounds||GARAGE_BOUNDS;this.idle=0;this.auto=false;this.autoSpeed=0;this.tr=null;this.enabled=true
  this.pointers=new Map();this._last=null;this._pinch=0;this._mid=null
  this._bind();this._apply()
 }
 get shots(){return this.garage?.shots||{}}
 setLimits(l={}){Object.assign(this.limits,l);if(l.panRadius!=null)this.panRadius=l.panRadius;this._clampGoal()}
 setKeepOut(box){this.keepOut=box}
 autoOrbit(on=true){this.auto=!!on;this.idle=0}
 // shot: name in garage.shots or {pos,target,fov}
 goTo(shot,seconds=1.1){
  const s=typeof shot==='string'?this.shots[shot]:shot;if(!s)return false
  const tg=new T.Vector3(...s.target),off=new T.Vector3(...s.pos).sub(tg),d=Math.max(.05,off.length())
  const to={target:tg,yaw:Math.atan2(off.x,off.z),pitch:Math.asin(Math.max(-1,Math.min(1,off.y/d))),dist:d,fov:s.fov||this.fov}
  this.anchor.copy(tg);this.vel.yaw=this.vel.pitch=0;this.idle=0;this.autoSpeed=0
  if(!(seconds>0)){this._adopt(to);this.tr=null;this._apply();return true}
  const from={target:this.target.clone(),yaw:this.yaw,pitch:this.pitch,dist:this.dist,fov:this.fov}
  const dy=wrapA(to.yaw-from.yaw),swing=Math.min(1,Math.abs(dy)/1.6+from.target.distanceTo(tg)/4)
  this.tr={from,to,dy,swing,t:0,dur:seconds};return true
 }
 _adopt(s){this.target.copy(s.target);this.yaw=s.yaw;this.pitch=s.pitch;this.dist=s.dist;this.fov=s.fov;Object.assign(this.goal,{yaw:s.yaw,pitch:s.pitch,dist:s.dist,fov:s.fov});this.goal.target.copy(s.target)}
 get transitioning(){return !!this.tr}
 update(dt=1/60){
  dt=Math.min(.1,Math.max(0,dt))
  if(this.tr){const tr=this.tr;tr.t+=dt/tr.dur;const t=Math.min(1,tr.t),e=ease(t),arc=Math.sin(Math.PI*e),{from:a,to:b}=tr
   this.target.lerpVectors(a.target,b.target,e);this.yaw=a.yaw+tr.dy*e
   this.pitch=lerp(a.pitch,b.pitch,e)+arc*.16*tr.swing
   this.dist=Math.exp(lerp(Math.log(a.dist),Math.log(b.dist),e))*(1+arc*.22*tr.swing);this.fov=lerp(a.fov,b.fov,e)
   if(t>=1){this._adopt(b);this.tr=null}
   this._apply();return}
  this.idle+=dt
  if(!this.pointers.size){this.goal.yaw+=this.vel.yaw*dt;this.goal.pitch+=this.vel.pitch*dt;const f=Math.exp(-dt*3.2);this.vel.yaw*=f;this.vel.pitch*=f}
  if(this.auto&&this.idle>8){this.autoSpeed=Math.min(.09,this.autoSpeed+dt*.03);this.goal.yaw+=this.autoSpeed*dt}else this.autoSpeed=0
  this._clampGoal()
  const k=1-Math.exp(-dt*9),g=this.goal
  this.yaw+=wrapA(g.yaw-this.yaw)*k;this.pitch+=(g.pitch-this.pitch)*k;this.dist=Math.exp(lerp(Math.log(this.dist),Math.log(g.dist),k));this.fov+=(g.fov-this.fov)*k;this.target.lerp(g.target,k)
  this._apply()
 }
 _clampGoal(){const g=this.goal,l=this.limits;g.pitch=Math.max(l.minPitch,Math.min(l.maxPitch,g.pitch));g.dist=Math.max(l.minDist,Math.min(l.maxDist,g.dist))
  const o=g.target.clone().sub(this.anchor);if(o.length()>this.panRadius)g.target.copy(this.anchor).add(o.setLength(this.panRadius));g.target.y=Math.max(.05,Math.min(2.4,g.target.y))}
 _apply(){
  const c=this.camera,cp=Math.cos(this.pitch),p=new T.Vector3(Math.sin(this.yaw)*cp,Math.sin(this.pitch),Math.cos(this.yaw)*cp).multiplyScalar(this.dist).add(this.target)
  const ko=this.keepOut||this.garage?.keepOut
  if(ko){ // keep-out box is in turntable space (it spins with the car): test and push out through the nearest face
   const ry=this.garage?.turntable?.rotation.y||0;p.applyAxisAngle(Y_AXIS,-ry)
   if(p.x>ko.min.x&&p.x<ko.max.x&&p.y>ko.min.y&&p.y<ko.max.y&&p.z>ko.min.z&&p.z<ko.max.z){
    const d=[p.x-ko.min.x,ko.max.x-p.x,ko.max.y-p.y,p.z-ko.min.z,ko.max.z-p.z],i=d.indexOf(Math.min(...d))
    if(i===0)p.x=ko.min.x;else if(i===1)p.x=ko.max.x;else if(i===2)p.y=ko.max.y;else if(i===3)p.z=ko.min.z;else p.z=ko.max.z}
   p.applyAxisAngle(Y_AXIS,ry)}
  const b=this.bounds;p.x=Math.max(b.min[0],Math.min(b.max[0],p.x));p.y=Math.max(b.min[1],Math.min(b.max[1],p.y));p.z=Math.max(b.min[2],Math.min(b.max[2],p.z))
  c.position.copy(p);c.up.set(0,1,0);c.lookAt(this.target)
  if(Math.abs(c.fov-this.fov)>1e-3){c.fov=this.fov;c.updateProjectionMatrix()}
 }
 _input(){this.idle=0;this.autoSpeed=0;if(this.tr){const s={target:this.target.clone(),yaw:this.yaw,pitch:this.pitch,dist:this.dist,fov:this.tr.to.fov};this.tr=null;this._adopt(s);this.fov=this.camera.fov}}
 _bind(){
  const el=this.el;if(!el)return
  el.style.touchAction='none'
  const pan=(dx,dy)=>{const m=this.camera.matrixWorld,right=new T.Vector3().setFromMatrixColumn(m,0),up=new T.Vector3().setFromMatrixColumn(m,1),s=this.dist*.0011*(this.fov/38);this.goal.target.addScaledVector(right,-dx*s).addScaledVector(up,dy*s)}
  this._on={
   pointerdown:e=>{if(!this.enabled)return;this._input();el.setPointerCapture?.(e.pointerId);this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:e.button===2||e.shiftKey||e.ctrlKey});this.vel.yaw=this.vel.pitch=0;if(this.pointers.size===2){const [a,b]=[...this.pointers.values()];this._pinch=Math.hypot(a.x-b.x,a.y-b.y);this._mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2}}},
   pointermove:e=>{const p=this.pointers.get(e.pointerId);if(!p||!this.enabled)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;this._input()
    if(this.pointers.size>=2){const [a,b]=[...this.pointers.values()],d=Math.hypot(a.x-b.x,a.y-b.y),mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};if(this._pinch>0)this.goal.dist*=this._pinch/Math.max(1,d);if(this._mid)pan(mid.x-this._mid.x,mid.y-this._mid.y);this._pinch=d;this._mid=mid;return}
    if(p.pan){pan(dx,dy);return}
    const ky=.0058,kp=.0042;this.goal.yaw-=dx*ky;this.goal.pitch+=dy*kp;const dt=Math.max(.014,(e.timeStamp-(this._t||0))/1000);this._t=e.timeStamp;this.vel.yaw=Math.max(-2.6,Math.min(2.6,-dx*ky/dt*.5));this.vel.pitch=Math.max(-1.2,Math.min(1.2,dy*kp/dt*.3))},
   pointerup:e=>{this.pointers.delete(e.pointerId);this._pinch=0;this._mid=null;if(performance.now()-(this._t||0)>80)this.vel.yaw=this.vel.pitch=0},
   wheel:e=>{if(!this.enabled)return;e.preventDefault();this._input();const d=e.deltaY*(e.deltaMode===1?33:e.deltaMode===2?400:1);this.goal.dist*=Math.exp(Math.max(-.5,Math.min(.5,d*.0011)))},
   contextmenu:e=>e.preventDefault()
  }
  this._on.pointercancel=this._on.pointerup
  for(const [n,f] of Object.entries(this._on))el.addEventListener(n,f,n==='wheel'?{passive:false}:undefined)
 }
 dispose(){if(this.el&&this._on)for(const [n,f] of Object.entries(this._on))this.el.removeEventListener(n,f)}
}
