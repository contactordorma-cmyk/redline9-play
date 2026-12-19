// Redline Nine — roadside world for the Grand Loop, built in 128 m chunks along the road.
// Each district has its own street furniture and buildings: downtown blocks with intersections,
// signals and sidewalks; suburbs with houses, a gas station, a dealership and a performance shop;
// the industrial yards; the interstate with barriers, gantries and overpasses; the elevated skyway
// and the suspension bridge; the mountain pass with guardrails, overlooks and forest.
// Geometry is batched per material (vertex colours carry most tints) to keep draw calls low.
import * as T from './lib/three.module.min.js'
import {frame,LOOP,zone,lanes,LANE,pieceList} from './route.js?v=1'
import {height,SEA,probe} from './terrain.js?v=2'
import {rng,painted} from './scenery.js?v=9'

export const CHUNK=128
const NCH=LOOP/CHUNK
const PIECES=pieceList()
// contiguous runs of bridge pieces and of tunnel pieces (portals only at the run's two ends)
const runs=test=>{const R=[];for(const p of PIECES)if(test(p)){const l=R[R.length-1];if(l&&Math.abs(l.end-p.start)<1)l.end=p.end;else R.push({start:p.start,end:p.end})}return R}
const SPANS=runs(p=>p.key==='bridge'),TUNNELS=runs(p=>p.flags.includes('T'))
const pt=(p,l,h=0)=>[p.x+l*p.cos,p.y+h,p.z+l*p.sin]
const C=(hex)=>[(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255]
const COL={curb:C(0xb9b6ae),walk:C(0xa7a49c),walk2:C(0x8f8c85),median:C(0x6f7b4d),barrier:C(0xb4b1a8),steel:C(0x8a8d90),dark:C(0x2a2c2f),pole:C(0x4a4e52),yellow:C(0xffc72c),white:C(0xf2efe6),red:C(0xb3261e),green:C(0x1c6b3c),roof:C(0x3d3a3a),roof2:C(0x5b3d33),lawn:C(0x51683a),hedge:C(0x34502c),brick:C(0x8a5a46),cream:C(0xd8cfba),blue:C(0x2f4f7a),grey:C(0x6e7176),rust:C(0x7d4b32),tank:C(0xc9c8c2),gravel:C(0x8c8577),wood:C(0x6d5440),stone:C(0x9a958b)}

class Batch{
 constructor(){this.L={}}
 layer(id){return this.L[id]??={p:[],t:[],i:[],c:[]}}
 quad(id,a,b,c,d,col=null,u=1,v=1,x=0,y=0){
  const m=this.layer(id),n=m.p.length/3
  m.p.push(...a,...b,...c,...d);m.t.push(x,y,x+u,y,x+u,y+v,x,y+v);m.i.push(n,n+1,n+2,n,n+2,n+3)
  if(col)for(let k=0;k<4;k++)m.c.push(col[0],col[1],col[2])
 }
 box(id,pos,w,h,l,ang=0,col=null,uv=[1,1]){
  const cs=Math.cos(ang),sn=Math.sin(ang)
  const q=(x,y,z)=>[pos[0]+cs*x+sn*z,pos[1]+y,pos[2]+cs*z-sn*x]
  const a=-w/2,b=w/2,c=-l/2,d=l/2
  const p=[q(a,0,d),q(b,0,d),q(b,h,d),q(a,h,d),q(b,0,c),q(a,0,c),q(a,h,c),q(b,h,c)]
  for(const [i,j,k,m] of [[0,1,2,3],[4,5,6,7],[1,4,7,2],[5,0,3,6],[3,2,7,6]])this.quad(id,p[i],p[j],p[k],p[m],col,...uv)
 }
 // a roof ridge (gable) over a w x l footprint
 gable(id,pos,w,l,h,ang,col){
  const cs=Math.cos(ang),sn=Math.sin(ang),q=(x,y,z)=>[pos[0]+cs*x+sn*z,pos[1]+y,pos[2]+cs*z-sn*x]
  const a=-w/2-.4,b=w/2+.4,c=-l/2-.3,d=l/2+.3
  this.quad(id,q(a,0,d),q(0,h,d),q(0,h,c),q(a,0,c),col)
  this.quad(id,q(0,h,d),q(b,0,d),q(b,0,c),q(0,h,c),col)
  this.quad(id,q(a,0,d),q(b,0,d),q(0,h,d),q(0,h,d),col);this.quad(id,q(b,0,c),q(a,0,c),q(0,h,c),q(0,h,c),col)
 }
 strip(id,p,n,x1,x2,h1,h2=h1,col=null,u=1,v=1,y=0){this.quad(id,pt(p,x1,h1),pt(p,x2,h1),pt(n,x2,h2),pt(n,x1,h2),col,u,v,0,y)}
 wall(id,p,n,x,h1,h2,col=null){this.quad(id,pt(p,x,h1),pt(n,x,h1),pt(n,x,h2),pt(p,x,h2),col)}
 plane(id,p,w,h,ang=0,col=null){
  const dx=Math.cos(ang)*w*.5,dz=-Math.sin(ang)*w*.5,f=(s,y)=>[p[0]+dx*s,p[1]+y,p[2]+dz*s]
  this.quad(id,f(-1,0),f(1,0),f(1,h),f(-1,h),col)
 }
 bake(mats){
  const group=new T.Group()
  for(const [id,m] of Object.entries(this.L)){
   if(!m.i.length)continue
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(m.p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(m.t,2));geo.setIndex(m.i)
   if(m.c.length===m.p.length)geo.setAttribute('color',new T.Float32BufferAttribute(m.c,3))
   if(!mats[id]?.isMeshBasicMaterial)geo.computeVertexNormals()
   const mesh=new T.Mesh(geo,mats[id]||mats.paint)
   mesh.receiveShadow=true;mesh.castShadow=/paint|metal|zinc|facade|leaf|concrete|board/.test(id)
   if(/leaf/.test(id)||mats[id]?.isMeshBasicMaterial)mesh.userData.noAO=true // unlit signs and lamps have no normals: AO turned them grey
   if(id==='leaf9'){mesh.userData.grass=true;mesh.castShadow=false}
   group.add(mesh)
  }
  return group
 }
}

// ---------- shared roadside textures and materials ----------
export function worldMaterials(base){
 const std=o=>new T.MeshStandardMaterial(o),basic=o=>new T.MeshBasicMaterial(o)
 const rep=t=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t}
 const m={
  paint:std({vertexColors:true,roughness:.72,side:T.DoubleSide}),
  metal:std({vertexColors:true,roughness:.34,metalness:.75,side:T.DoubleSide}),
  zinc:std({vertexColors:true,roughness:.42,metalness:.8,side:T.DoubleSide}),
  glow:basic({vertexColors:true,toneMapped:false}),
  lamp:basic({color:0xfff0d2,toneMapped:false}),
  // light pools on the asphalt under each lamp head: additive, faded in by atmos.js at dusk and night
  pool:basic({map:painted(128,128,(g,w,h)=>{const r=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.25,'rgba(255,255,255,.72)');r.addColorStop(.6,'rgba(255,255,255,.22)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,w,h)}),
   color:0,transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}),
  concrete:std({map:rep(painted(256,256,(g,w,h)=>{g.fillStyle='#a8a59d';g.fillRect(0,0,w,h);const r=rng(77);for(let i=0;i<5200;i++){const v=150+r()*60|0;g.fillStyle=`rgba(${v},${v-3},${v-8},.25)`;g.fillRect(r()*w,r()*h,1+r()*2,1+r()*2)}g.strokeStyle='#7e7b74';g.lineWidth=2;g.strokeRect(0,0,w,h);g.beginPath();g.moveTo(w/2,0);g.lineTo(w/2,h);g.stroke()})),vertexColors:true,roughness:.86,side:T.DoubleSide}),
  zebra:std({color:0xeeeae0,roughness:.6,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),
 }
 const signs=[['DOWNTOWN','Financial District  ·  Harbor Tunnel','EXIT 12'],['BAY BRIDGE','Midtown Skyway  ·  Westwood','EXIT 14'],['REDLINE PASS','Summit Tunnel  ·  Scenic Overlooks','EXIT 31'],['IRONWORKS','Port  ·  Rail Yards','EXIT 22'],['WESTWOOD','Shopping  ·  Auto Mile','EXIT 18'],['CANYON EXPWY','Downtown  ·  Airport','EXIT 40']]
 signs.forEach(([a,b,c],k)=>{m['gantry'+k]=basic({map:painted(1024,384,(g,w,h)=>{
  g.fillStyle='#0b6b3a';g.fillRect(0,0,w,h);g.strokeStyle='#f4f4ef';g.lineWidth=10;g.strokeRect(14,14,w-28,h-28)
  g.fillStyle='#f4f4ef';g.font='bold 120px Arial';g.fillText(a,60,170);g.font='48px Arial';g.fillText(b,62,250)
  g.fillStyle='#ffd43b';g.fillRect(w-250,32,206,70);g.fillStyle='#111';g.font='bold 46px Arial';g.fillText(c,w-232,84)
  g.fillStyle='#f4f4ef';g.font='bold 110px Arial';g.fillText('↑',w-150,330)}),side:T.DoubleSide})})
 const brand=[['FUEL  ·  24H','#c8102e','#fff'],['AUTOHAUS NINE','#111418','#e8e8e8'],['REDLINE PERFORMANCE','#ff422b','#111'],['WESTWOOD MARKET','#2b5d34','#fff'],['HARBOR CAFE','#3b2a20','#f3d9a4'],['CITY BANK','#123a6b','#fff'],['NINE TOWER','#222','#ffb020']]
 brand.forEach(([t,bg,fg],k)=>{m['brand'+k]=basic({map:painted(1024,192,(g,w,h)=>{g.fillStyle=bg;g.fillRect(0,0,w,h);g.fillStyle=fg;g.font='bold 104px Arial';const tw=g.measureText(t).width;g.fillText(t,(w-tw)/2,138)}),side:T.DoubleSide,toneMapped:false})})
 m.chevron=basic({map:painted(128,160,(c,w,h)=>{c.fillStyle='#ffc82e';c.fillRect(0,0,w,h);c.fillStyle='#0c0d0f';c.beginPath();c.moveTo(18,6);c.lineTo(70,6);c.lineTo(118,80);c.lineTo(70,154);c.lineTo(18,154);c.lineTo(66,80);c.fill()}),side:T.DoubleSide})
 m.chevronL=basic({map:painted(128,160,(c,w,h)=>{c.fillStyle='#ffc82e';c.fillRect(0,0,w,h);c.translate(w,0);c.scale(-1,1);c.fillStyle='#0c0d0f';c.beginPath();c.moveTo(18,6);c.lineTo(70,6);c.lineTo(118,80);c.lineTo(70,154);c.lineTo(18,154);c.lineTo(66,80);c.fill()}),side:T.DoubleSide})
 m.speed=basic({map:painted(128,160,(c,w,h)=>{c.fillStyle='#fff';c.fillRect(0,0,w,h);c.strokeStyle='#111';c.lineWidth=6;c.strokeRect(6,6,w-12,h-12);c.fillStyle='#111';c.font='bold 26px Arial';c.fillText('SPEED',22,46);c.fillText('LIMIT',26,76);c.font='bold 58px Arial';c.fillText('45',30,136)}),side:T.DoubleSide})
 return Object.assign(base,m)
}

// ---------- the chunk ----------
const kindAt=s=>{let w=((s%LOOP)+LOOP)%LOOP,i=0;while(i<PIECES.length-1&&PIECES[i+1].start<=w)i++;return PIECES[i]}
export function chunk(index,mats){
 const j=((index%NCH)+NCH)%NCH,a=j*CHUNK,b=a+CHUNK,random=rng(j*7919+67421),g=new Batch()
 const piece=kindAt(a+64),Z=zone(a+64),kind=Z.kind,flags=piece.flags
 // ----- per 2 m: carriageway, markings, edges, district surfaces -----
 for(let s=a;s<b;s+=2){
  const p=frame(s),n=frame(s+2),q=kindAt(s),zk=zone(s).kind,{lo,hi}=lanes(s),l2=lanes(s+2)
  const L=(lo-.5)*LANE,R=(hi+.5)*LANE,L2=(l2.lo-.5)*LANE,R2=(l2.hi+.5)*LANE
  const tunnel=q.flags.includes('T'),deck=q.flags.includes('E')||q.flags.includes('B')
  // asphalt: our carriageway plus shoulders (tapering with the lanes)
  g.quad('road',pt(p,L-1.15,0),pt(p,R+1.15,0),pt(n,R2+1.15,0),pt(n,L2-1.15,0),null,1,.25,0,s*.125)
  // edge lines: yellow on the median side, white on the outside
  g.quad('line',pt(p,R+.155,.012),pt(p,R+.305,.012),pt(n,R2+.305,.012),pt(n,R2+.155,.012),COL.white)
  g.quad('line',pt(p,L-.305,.012),pt(p,L-.155,.012),pt(n,L2-.155,.012),pt(n,L2-.305,.012),COL.yellow)
  // lane lines between lanes that exist on both ends of this step
  if(((s%12)+12)%12<4)for(let k=Math.ceil(Math.max(lo,l2.lo)-.02);k<Math.floor(Math.min(hi,l2.hi)+.02);k++){const x=(k+.5)*LANE;g.strip('line',p,n,x-.075,x+.075,.014,.014,COL.white)}
  // tyre-polished wheel tracks
  for(let k=Math.ceil(lo-.02);k<=Math.floor(hi+.02);k++)for(const o of [-.81,.81])g.strip('stripe',p,n,k*LANE+o-.21,k*LANE+o+.21,.007)
  if(s%8===0)for(const x of [L-.23,R+.23])g.box('glow',pt(p,x,.011),.115,.035,.16,p.yaw,C(0xff9933))
  if(tunnel){tunnelStep(g,s,p,n,L,R);continue}
  if(deck){deckStep(g,s,p,n,L,R,q.flags.includes('B'));continue}
  if(zk==='city'||zk==='suburb'||zk==='industrial')urbanStep(g,s,p,n,L,R,zk,q)
  else if(zk==='highway')highwayStep(g,s,p,n,L,R,hi-lo+1)
  else mountainStep(g,s,p,n,L,R)
 }
 // ----- district features -----
 if(flags.includes('T'))tunnelPortals(g,a,b)
 else if(kind==='elevated'||kind==='bridge')deckFeatures(g,a,b,kind,random)
 else if(kind==='city'||kind==='suburb'||kind==='industrial')urbanFeatures(g,a,b,kind,piece,random)
 else if(kind==='highway')highwayFeatures(g,a,b,random,j)
 else mountainFeatures(g,a,b,piece,random)
 return g.bake(mats)
}

// ---------- per-step builders ----------
function tunnelStep(g,s,p,n,L,R){
 const l=L-1.2,r=R+1.2,H=6.9
 g.strip('paint',n,p,l,r,H,H,COL.dark)            // ceiling (faces down)
 g.wall('concrete',p,n,l,-.25,H,C(0xc9c5ba));g.wall('concrete',n,p,r,-.25,H,C(0xc9c5ba))
 g.wall('paint',p,n,l+.01,1.7,1.95,COL.yellow);g.wall('paint',n,p,r-.01,1.7,1.95,COL.yellow)
 if(s%8===0)for(const x of [L+.3,R-.3])g.box('lamp',pt(p,x,H-.18),.4,.12,2.1,p.yaw)
 if(s%24===0)for(const [x,sd] of [[l,1],[r,-1]])g.box('glow',pt(p,x+sd*.06,.9),.08,.28,.5,p.yaw,C(0x2fd86b))
}
function deckStep(g,s,p,n,L,R,bridge){
 const l=L-1.4,r=R+1.4
 g.strip('paint',n,p,l-.4,r+.4,-1.9,-1.9,C(0x8f8b82))          // deck soffit
 g.wall('paint',p,n,l-.4,-1.9,.15,C(0xa39f95));g.wall('paint',n,p,r+.4,-1.9,.15,C(0xa39f95))
 for(const [x,sd] of [[l,1],[r,-1]]){
  // jersey barrier with a steel top rail
  g.wall('paint',sd>0?p:n,sd>0?n:p,x+sd*.25,0,.85,COL.barrier);g.wall('paint',sd>0?n:p,sd>0?p:n,x-sd*.12,0,.85,COL.barrier)
  g.strip('paint',p,n,Math.min(x-sd*.12,x+sd*.25),Math.max(x-sd*.12,x+sd*.25),.85,.85,COL.barrier)
  if(bridge)g.strip('metal',p,n,x-sd*.05-.06,x-sd*.05+.06,1.25,1.25,COL.steel)
  if(bridge&&s%4===0)g.box('metal',pt(p,x-sd*.05,.85),.06,.4,.06,p.yaw,COL.steel)
 }
 g.strip('concrete',p,n,L-1.15,l,0,0,COL.curb);g.strip('concrete',p,n,R+1.15,r,0,0,COL.curb)
}
function urbanStep(g,s,p,n,L,R,zk,q){
 const city=zk==='city',walk=city?5.2:zk==='suburb'?3.2:2.2
 const cross=crossAt(s,q)
 // right curb and sidewalk (broken at cross streets)
 if(!cross){
  g.wall('paint',n,p,R+1.15,-.05,.15,COL.curb)
  g.strip('concrete',p,n,R+1.15,R+1.15+walk,.15,.15,city?COL.walk:COL.walk2,1,1)
  if(zk==='suburb')g.strip('paint',p,n,R+1.15+walk,R+1.15+walk+9,.05,.05,COL.lawn)
 }
 // median
 const m0=L-1.15,m1=m0-2.6
 g.wall('paint',p,n,m0,-.05,.18,COL.curb);g.wall('paint',n,p,m1,-.05,.18,COL.curb)
 g.strip('paint',p,n,m1,m0,.18,.18,cross?COL.walk:zk==='industrial'?COL.walk2:COL.median)
 // oncoming carriageway (same number of lanes), markings mirrored
 const {lo,hi}=lanes(s),lanesN=hi-lo+1,o0=m1,o1=o0-1.15-lanesN*LANE-1.15
 g.strip('road',p,n,o1,o0,0,0,null,1,.25,s*.125)
 g.strip('line',p,n,o0-.305,o0-.155,.012,.012,COL.yellow)
 g.strip('line',p,n,o1+.155,o1+.305,.012,.012,COL.white)
 if(((s%12)+12)%12<4)for(let k=1;k<lanesN;k++){const x=o0-1.15-k*LANE;g.strip('line',p,n,x-.075,x+.075,.014,.014,COL.white)}
 if(!cross){
  g.wall('paint',p,n,o1,-.05,.15,COL.curb)
  g.strip('concrete',p,n,o1-walk,o1,.15,.15,city?COL.walk:COL.walk2)
 }
}
function highwayStep(g,s,p,n,L,R,lanesN){
 // paved shoulder, rumble strip, guardrail outside; inner shoulder and concrete median barrier
 g.quad('road',pt(p,R+1.15,0),pt(p,R+3.2,0),pt(n,R+3.2,0),pt(n,R+1.15,0),null,.15,.25,.82,s*.125)
 if(s%4<2)g.strip('paint',p,n,R+.5,R+.9,.009,.009,C(0x9a9890))
 guardrail(g,s,p,n,R+3.5,1)
 const b=L-1.5
 g.strip('road',p,n,b,L-1.15,0,0,null,1,.25,s*.125)
 g.wall('paint',p,n,b,0,.82,COL.barrier);g.wall('paint',n,p,b-.6,0,.82,COL.barrier);g.strip('paint',p,n,b-.6,b,.82,.82,COL.barrier)
 // oncoming carriageway
 const o0=b-.6,o1=o0-1.5-lanesN*LANE-3.2
 g.strip('road',p,n,o1,o0,0,0,null,1,.25,s*.125)
 g.strip('line',p,n,o0-1.65,o0-1.5,.012,.012,COL.yellow);g.strip('line',p,n,o1+3.05,o1+3.2,.012,.012,COL.white)
 if(((s%12)+12)%12<4)for(let k=1;k<lanesN;k++){const x=o0-1.5-k*LANE;g.strip('line',p,n,x-.075,x+.075,.014,.014,COL.white)}
 guardrail(g,s,p,n,o1-.3,-1)
}
function mountainStep(g,s,p,n,L,R){
 g.quad('road',pt(p,R+1.15,0),pt(p,R+1.8,0),pt(n,R+1.8,0),pt(n,R+1.15,0),null,.048,.25,.94,s*.125);g.quad('road',pt(p,L-1.8,0),pt(p,L-1.15,0),pt(n,L-1.15,0),pt(n,L-1.8,0),null,.048,.25,.012,s*.125)
 // a guardrail wherever the ground falls away; a gutter where the road is cut into the slope
 for(const [x,sd] of [[R+2.05,1],[L-2.05,-1]]){
  const f=frame(s+1),gx=f.x+(x+sd*9)*f.cos,gz=f.z+(x+sd*9)*f.sin,h=height(gx,gz,false)
  // gravel shoulder falling from the asphalt edge to the ground
  const e0=x-sd*.27,e1=x+sd*1.5,u0=s*.4
  if(sd>0)g.quad('gravel',pt(p,e0,.004),pt(p,e1,-.42),pt(n,e1,-.42),pt(n,e0,.004),null,.75,.8,0,u0)
  else g.quad('gravel',pt(p,e1,-.42),pt(p,e0,.004),pt(n,e0,.004),pt(n,e1,-.42),null,.75,.8,0,u0)
  // rails where the ground falls away and around the outside of every real bend
  if(h<f.y-1.6||(Math.abs(p.bend)>.006&&sd*p.bend<0))guardrail(g,s,p,n,x+sd*.45,sd)
   }
}
// Galvanised W-beam: two corrugations facing the road, on timber posts with block-outs.
const WBEAM=[[.44,.035],[.49,0],[.545,0],[.6,.075],[.655,0],[.71,0],[.76,.035]]
const ZINC=[.52,.6,.74,.46,.78,.66]
function guardrail(g,s,p,n,x,sd){
 const t=.93+.07*Math.sin(s*1.7)
 for(let k=0;k<6;k++){
  const [h1,d1]=WBEAM[k],[h2,d2]=WBEAM[k+1],v=ZINC[k]*t,c=[v,v*1.01,v*1.02]
  g.quad('zinc',pt(p,x+sd*d1,h1),pt(n,x+sd*d1,h1),pt(n,x+sd*d2,h2),pt(p,x+sd*d2,h2),c)
 }
 if(s%4===0){
  g.box('paint',pt(p,x+sd*.27,-.6),.16,1.42,.15,p.yaw,C(0x5d4f42))
  g.box('paint',pt(p,x+sd*.14,.43),.15,.34,.13,p.yaw,C(0x6a5a4b))
 }
 if(s%16===0)g.box('glow',pt(p,x-sd*.01,.58),.02,.07,.1,p.yaw,C(sd>0?0xffffff:0xffb020))
}

// ---------- city ----------
// Cross streets every 160 m on blocks marked X, away from bends.
function crossAt(s,q){
 if(!q.flags.includes('X'))return null
 const r=(((s-q.start)%160)+160)%160
 if(Math.abs(r-80)>9)return null
 if(s-q.start<60||q.end-s<60)return null
 if(Math.abs(frame(s).bend)>.002)return null
 return Math.round((s-q.start-80)/160)
}
// a pool of lamp light on the road surface, r metres across each way
function pool(g,s,x,r){const a=frame(s-r),b=frame(s+r);g.quad('pool',pt(a,x-r,.06),pt(a,x+r,.06),pt(b,x+r,.06),pt(b,x-r,.06),null)}
function streetLight(g,p,x,sd,double=false,s=null){
 g.box('paint',pt(p,x,0),.22,9.2,.22,p.yaw,COL.pole)
 for(const d of double?[-1,1]:[-sd]){
  const arm=pt(p,x+d*1.3,9);g.box('paint',arm,2.6,.14,.16,p.yaw,COL.pole)
  g.box('lamp',pt(p,x+d*2.4,8.9),.9,.1,.34,p.yaw)
  if(s!=null)pool(g,s,x+d*2.4,7)
 }
}
function tree(g,x,y,z,kind,Hh,random){
 if(kind===4)y-=Hh*.14 // the shrub cards have a soft base: bed it in the soil
 const w=Hh*[.5,.72,.6,1.1,1.6,.55,.6,.56,.74][kind],ang=random()*Math.PI,f=.7+random()*.4,col=[f,f,f]
 g.plane('leaf'+kind,[x,y-.3,z],w,Hh,ang,col);if(kind>5){for(const o of [1,2])g.plane('leaf'+kind,[x,y-.3,z],w*(1-o*.04),Hh,ang+o*Math.PI/3*1.04,col)}else g.plane('leaf'+kind,[x,y-.3,z],w*.94,Hh,ang+Math.PI/2,col)
}
// grass along the verge: low cards, only over soil, thinning away from the road
function verge(g,s,p,x0,sd,random,n=3){
 for(let k=0;k<n;k++){
  const off=x0+sd*(.3+Math.pow(random(),1.6)*11),q=s+random()*2,f=frame(q),x=f.x+off*f.cos,z=f.z+off*f.sin,y=height(x,z,true)
  if(y<SEA+.6||Math.abs(y-p.y)>7||probe.d<1.1)continue
  const h=.28+random()*.42,c=.7+random()*.5;g.plane('leaf9',[x,y-.05,z],h*3.4,h,random()*Math.PI,[c,c,c*(.8+random()*.2)])
 }
}
function signal(g,p,x,lanesX,sd){
 // mast arm signal on the near-right corner, one head per lane
 g.box('paint',pt(p,x,0),.32,7.2,.32,p.yaw,COL.dark)
 const span=Math.abs(x-lanesX[0])+1.5
 const mid=pt(p,x-sd*span/2,6.9);g.box('paint',mid,span,.22,.22,p.yaw,COL.dark)
 for(const lx of lanesX){
  g.box('paint',pt(p,lx,5.6),.42,1.3,.36,p.yaw,COL.dark)
  for(const [h,c] of [[6.62,0x3a0b08],[6.22,0x3a2a08],[5.82,0x22ff88]])g.box('glow',pt(frame(p._s-.2),lx,h),.24,.24,.05,p.yaw,C(c))
 }
 g.box('paint',pt(p,x,2.6),.36,.6,.3,p.yaw,COL.dark)
}
function urbanFeatures(g,a,b,kind,piece,random){
 const city=kind==='city',sub=kind==='suburb',walk=city?5.2:sub?3.2:2.2
 for(let s=a;s<b;s+=2){
  const q=kindAt(s),p=frame(s),{lo,hi}=lanes(s),L=(lo-.5)*LANE,R=(hi+.5)*LANE,lanesN=hi-lo+1
  const o1=L-1.15-2.6-1.15-lanesN*LANE-1.15,cross=crossAt(s,q)
  // cross street: asphalt both ways, zebra crossings, stop line, signals
  if(cross!==null&&crossAt(s-2,q)===null){
   const c=frame(s+8),ang=c.yaw+Math.PI/2
   for(const sd of [1,-1]){
    const x0=sd>0?R+1.15:o1,len=70
    for(let t=0;t<len;t+=4){const u=frame(s+8),cx=x0+sd*(t+2);g.box('road',pt(u,cx,-.02),4.2,.02,16,u.yaw,null,[1,4])}
   }
   for(const ds of [-1,17]){const z=frame(s+ds);for(let x=L-.5;x<R+.5;x+=1.1)g.box('zebra',pt(z,x+.3,.013),.55,.006,3,z.yaw)}
   const st=frame(s-2.5);g.strip('line',st,frame(s-2),L,R,.014,.014,COL.white)
   const sp=frame(s-1);sp._s=s-1
   const lx=[];for(let k=Math.ceil(lo);k<=Math.floor(hi);k++)lx.push(k*LANE)
   signal(g,sp,R+2.2,lx,1)
   const far=frame(s+18);g.box('paint',pt(far,o1-1.5,0),.3,6.4,.3,far.yaw,COL.dark)
   // a couple of cars waiting on the cross street
   for(const sd of [1,-1])if(random()<.7){const u=frame(s+3+random()*4),x=sd>0?R+14+random()*20:o1-14-random()*20;g.box('metal',pt(u,x,.25),1.9,1.25,4.5,u.yaw+Math.PI/2,C([0x2b2f36,0x8c1c13,0xd8d8d2,0x1f3d6b,0x555a60][Math.floor(random()*5)]))}
  }
  if(cross!==null)continue
  // street lights, median lights, trees and furniture on a rhythm
  if(s%32===0){streetLight(g,p,R+1.55,1,false,s);streetLight(g,p,L-1.15-1.3,1,true,s)}
  if(city&&s%12===6){const x=R+1.15+walk-1.1,y=p.y+.15;tree(g,p.x+x*p.cos,y,p.z+x*p.sin,2,7+random()*3,random);g.box('paint',pt(p,x,.15),1.4,.04,1.4,p.yaw,COL.dark)}
  if(sub&&s%14===0&&random()<.7){const x=R+1.15+walk+3+random()*5,y=p.y;tree(g,p.x+x*p.cos,y,p.z+x*p.sin,random()<.5?3:1,8+random()*6,random)}
  if(city&&s%46===10)g.box('paint',pt(p,R+1.7,.15),.5,.9,.5,p.yaw,COL.red) // hydrant
  if(city&&s%38===20){g.box('paint',pt(p,R+1.15+walk-.6,.15),.6,1,.6,p.yaw,C(0x2e4f3d))}
  if((city||sub)&&s%420===200){ // bus stop
   const x=R+1.15+walk-1.2;g.box('metal',pt(p,x,.15),.1,2.6,6,p.yaw,COL.steel);g.box('glass0',pt(p,x+.6,2.7),1.6,.12,6.2,p.yaw);g.box('paint',pt(p,x-.2,.6),.5,.08,4,p.yaw,COL.wood)
  }
  if(city&&s%64===40)g.box('paint',pt(p,L-1.15-1.3,.18),1.6,.9,8,p.yaw,COL.hedge)
 }
 // buildings along both frontages
 for(const sd of [1,-1]){
  let s=a+random()*6
  while(s<b){
   const q=kindAt(s),p=frame(s),{lo,hi}=lanes(s),L=(lo-.5)*LANE,R=(hi+.5)*LANE,lanesN=hi-lo+1
   const o1=L-1.15-2.6-1.15-lanesN*LANE-1.15
   const edge=sd>0?R+1.15+walk:o1-walk
   if(crossAt(s,q)!==null||crossAt(s+20,q)!==null||crossAt(s-6,q)!==null){s+=8;continue}
   if(Math.abs(p.bend)>.006&&sd*p.bend>0){s+=10;continue} // inside of a tight corner stays open
   s=lot(g,s,p,edge,sd,kind,q,random)
  }
 }
}
// Places one building or lot at s on side sd; returns the next free s.
function lot(g,s,p,edge,sd,kind,q,random){
 const yb=p.y+.1,yaw=p.yaw
 if(kind==='city'){
  const w=16+random()*22,d=18+random()*20,down=q.key==='downtown'
  const h=down?(random()<.35?60+random()*150:18+random()*45):10+random()*26
  const x=edge+sd*(d/2+.5),c=frame(s+w/2),fac='facade'+Math.floor(random()*(h>50?3:5))
  g.box(fac,pt(c,x,-6),d,h+6,w,yaw)
  if(h>60&&random()<.6)g.box(fac,pt(c,x,h),d*.7,h*.18,w*.7,yaw)        // setback crown
  g.box('paint',pt(c,x,h),d*.5,2.6,w*.5,yaw,C(0x5c5f63))                // rooftop plant
  if(random()<.5){const k=4+Math.floor(random()*3);g.box('brand'+k,pt(c,edge+sd*.25,4.3),.12,1.2,Math.min(w-2,9),yaw)}
  // awning over the shop fronts
  g.box('paint',pt(c,edge+sd*1.2,3.4),2.4,.12,w-1,yaw,C([0x1d3b2a,0x5b1a12,0x222a36,0x3a3229][Math.floor(random()*4)]))
  return s+w+(random()<.2?6:1.5)
 }
 if(kind==='suburb'){
  const r=random(),z=frame(s+12),c=z
  // the Westwood auto mile: dealership, performance shop and a gas station at fixed spots
  const local=s-q.start
  if(sd>0&&q.index%3===1&&local>180&&local<260){gasStation(g,s,edge,sd);return s+80}
  if(sd>0&&q.index%3===2&&local>300&&local<380){dealership(g,s,edge,sd,random);return s+90}
  if(sd<0&&q.index%3===0&&local>420&&local<500){perfShop(g,s,edge,sd);return s+70}
  if(r<.12){ // strip mall with a parking lot
   const w=56,x=edge+sd*34,f=frame(s+w/2)
   g.strip('road',frame(s),frame(s+w),Math.min(edge+sd*2,edge+sd*22),Math.max(edge+sd*2,edge+sd*22),.04,.04,null,1,.25)
   g.box('paint',pt(f,x,-1),18,6.4,w,yaw,COL.cream);g.box('paint',pt(f,x,5.4),19,.6,w+1,yaw,COL.roof)
   g.box('brand3',pt(f,x-sd*9.05,4.2),.1,1.4,14,yaw)
   for(let k=0;k<5;k++)if(random()<.65){const u=frame(s+6+k*10);g.box('metal',pt(u,edge+sd*(7+random()*10),.3),1.9,1.3,4.6,u.yaw+Math.PI/2,C([0x2b2f36,0x8c1c13,0xd8d8d2,0x1f3d6b][k%4]))}
   return s+w+4
  }
  const w=11+random()*5,d=10+random()*4,x=edge+sd*(10+d/2),f=frame(s+w/2)
  const wall=[COL.cream,COL.brick,C(0xb9c3c8),C(0xd9d2c3),C(0x8f9a86)][Math.floor(random()*5)]
  g.box('paint',pt(f,x,-1),d,4.2+1,w,yaw,wall)
  if(random()<.4)g.box('paint',pt(f,x,4.2),d,2.8,w,yaw,wall)
  const top=random()<.4?7:4.2
  g.gable('paint',pt(f,x,top),d,w,2.6,yaw,random()<.5?COL.roof:COL.roof2)
  for(let k=0;k<3;k++)g.box('glow',pt(frame(s+2+k*(w-3)/2),x-sd*(d/2+.02),1.6),.03,1.1,1.2,yaw,C(0x1d2730))
  g.strip('concrete',frame(s+w*.7),frame(s+w*.7+3.2),edge,edge+sd*(10-0.2),.06,.06,COL.walk2) // driveway
  if(random()<.6)g.box('metal',pt(frame(s+w*.7+1.6),edge+sd*6,.3),1.9,1.35,4.6,yaw+Math.PI/2,C([0x2b2f36,0x8c1c13,0xd8d8d2,0x1f3d6b,0x6b6f73][Math.floor(random()*5)]))
  g.box('paint',pt(frame(s+2),edge+sd*.8,0),.2,1.1,.2,yaw,COL.wood);g.box('paint',pt(frame(s+2),edge+sd*.8,1.1),.5,.4,.3,yaw,C(0x2f3b52)) // mailbox
  return s+w+6+random()*6
 }
 // industrial: warehouses, tanks, chimneys, fences
 const r=random()
 if(r<.18){
  const f=frame(s+16),x=edge+sd*28
  for(const dx of [-8,8])g.box('metal',pt(f,x+dx,0),12,14,12,yaw,COL.tank)
  g.box('metal',pt(f,x,13),20,.5,2,yaw,COL.steel)
  return s+36
 }
 if(r<.26){const f=frame(s+8);g.box('paint',pt(f,edge+sd*30,0),5,46,5,yaw,COL.brick);g.box('glow',pt(f,edge+sd*30,45.6),5.2,.4,5.2,yaw,C(0xff2a1a));return s+18}
 const w=40+random()*50,d=30+random()*30,h=9+random()*7,f=frame(s+w/2),x=edge+sd*(8+d/2)
 g.box('concrete',pt(f,x,-2),d,h+2,w,yaw,[COL.grey,COL.rust,COL.blue,C(0x9aa0a6)][Math.floor(random()*4)],[w/8,1])
 g.box('paint',pt(f,x,h),d+.6,.5,w+.6,yaw,COL.roof)
 for(let k=0;k<Math.floor(w/14);k++)g.box('paint',pt(frame(s+7+k*14),x-sd*(d/2+.03),0),.08,5,4.5,yaw,C(0x3b3f44)) // roll-up doors
 for(let t=0;t<w;t+=3)g.box('metal',pt(frame(s+t),edge+sd*1.5,0),.05,2.2,3,yaw,C(0x6d7073)) // chain-link fence
 return s+w+8
}
function gasStation(g,s,edge,sd){
 const f=frame(s+30),x=edge+sd*16,yaw=f.yaw
 g.strip('road',frame(s),frame(s+70),Math.min(edge,edge+sd*34),Math.max(edge,edge+sd*34),.04,.04,null,1,.25)
 g.box('paint',pt(f,x,5.2),14,.9,24,yaw,C(0xf4f4f0));g.box('paint',pt(f,x,6.1),14.2,.25,24.2,yaw,COL.red)
 g.box('lamp',pt(f,x,5.15),12,.05,22,yaw)
 for(const dz of [-8,0,8]){const u=frame(s+30+dz);for(const dx of [-3,3]){g.box('paint',pt(u,x+dx,0),.8,1.8,1.4,yaw,COL.cream);g.box('paint',pt(u,x+dx,0),.35,5.2,.35,yaw,COL.steel)}}
 const k=frame(s+58);g.box('paint',pt(k,edge+sd*24,0),12,4.2,16,yaw,COL.cream);g.box('glow',pt(k,edge+sd*(24-6.05),1.2),.05,2.2,12,yaw,C(0xfff2d0))
 g.box('paint',pt(frame(s+4),edge+sd*2,0),.4,8,.4,yaw,COL.steel);g.box('brand0',pt(frame(s+4),edge+sd*2,8),.2,1.8,7,yaw)
}
function dealership(g,s,edge,sd,random){
 const f=frame(s+45),x=edge+sd*30,yaw=f.yaw
 g.strip('road',frame(s),frame(s+90),Math.min(edge,edge+sd*18),Math.max(edge,edge+sd*18),.04,.04,null,1,.25)
 g.box('glass1',pt(f,x,0),20,8,44,yaw);g.box('paint',pt(f,x,8),21,1,45,yaw,C(0x1b1d20))
 g.box('brand1',pt(f,x-sd*10.6,8.1),.12,.9,26,yaw)
 g.box('lamp',pt(f,x-sd*10.3,7.6),.1,.12,40,yaw)
 const paint=[0xd8d8d2,0x111214,0x8c1c13,0x1f3d6b,0xff6a1f,0x6b6f73,0xc9b26a]
 for(let k=0;k<7;k++){const u=frame(s+12+k*10);g.box('metal',pt(u,edge+sd*(6+random()*.5),.3),1.95,1.25,4.6,yaw+Math.PI/2+.25*sd,C(paint[k]))}
 for(let k=0;k<5;k++){const u=frame(s+10+k*18);g.box('paint',pt(u,edge+sd*1.2,0),.12,6,.12,yaw,COL.steel);g.box('glow',pt(u,edge+sd*1.2,5.6),.5,.5,.05,yaw,C([0xff422b,0xffffff,0x3d9bff][k%3]))}
}
function perfShop(g,s,edge,sd){
 const f=frame(s+32),x=edge+sd*20,yaw=f.yaw
 g.strip('road',frame(s),frame(s+64),Math.min(edge,edge+sd*10),Math.max(edge,edge+sd*10),.04,.04,null,1,.25)
 g.box('paint',pt(f,x,0),20,9,48,yaw,C(0x1c1e22));g.box('paint',pt(f,x,9),20.4,.5,48.4,yaw,COL.red)
 for(let k=0;k<3;k++){const u=frame(s+16+k*16);g.box('glow',pt(u,x-sd*10.03,0),.06,4.6,6,yaw,C(0xd9dde2));g.box('paint',pt(u,x-sd*10.05,2.4),.04,.08,6,yaw,C(0x8a8e93))}
 g.box('brand2',pt(f,x-sd*10.15,6.6),.12,1.7,30,yaw)
 const c=frame(s+20);g.box('metal',pt(c,edge+sd*5,.3),1.95,1.15,4.5,yaw+Math.PI/2,C(0xff422b))
}

// ---------- elevated and bridge ----------
function deckFeatures(g,a,b,kind,random){
 const bridge=kind==='bridge'
 for(let s=a;s<b;s+=2){
  const p=frame(s),{lo,hi}=lanes(s),L=(lo-.5)*LANE-1.4,R=(hi+.5)*LANE+1.4,mid=(L+R)/2
  if(s%40===0&&!bridge){
   // pier: column to the ground and a hammerhead cap
   const gx=p.x+mid*p.cos,gz=p.z+mid*p.sin,gy=height(gx,gz,false)
   const H=p.y-1.9-gy
   if(H>1){g.box('concrete',[gx,gy-2,gz],2.6,H+2,2.6,p.yaw,COL.barrier);g.box('concrete',pt(p,mid,-3.4),R-L+.8,1.5,2.4,p.yaw,COL.barrier)}
  }
  if(s%36===0){g.box('paint',pt(p,R+.05,0),.2,9,.2,p.yaw,COL.pole);g.box('lamp',pt(p,R-1.3,8.9),2.6,.1,.4,p.yaw);pool(g,s,R-1.3,7)}
 }
 if(bridge){
  // two towers and main cables over the whole bridge (towers at 22% and 78% of its length)
  // the bridge is several route pieces long: span the towers and cables over all of them
  const z=SPANS.find(r=>a>=r.start-1&&a<r.end)||zone(a+1),len=z.end-z.start,t1=z.start+len*.22,t2=z.start+len*.78,top=88
  const Ldeck=s=>{const {lo}=lanes(s);return (lo-.5)*LANE-1.6},Rdeck=s=>{const {hi}=lanes(s);return (hi+.5)*LANE+1.6}
  for(const t of [t1,t2])if(t>=a&&t<b){
   const p=frame(t),gx=p.x,gz=p.z,base=Math.min(SEA-2,height(gx,gz,false))
   for(const x of [Ldeck(t)-1.2,Rdeck(t)+1.2]){g.box('concrete',pt(p,x,base-p.y),3.2,top-(base-p.y),4.2,p.yaw,C(0xb7b2a8));g.box('glow',pt(p,x,top+.1),.6,.5,.6,p.yaw,C(0xff2016))}
   for(const h of [-4.5,34,top-6])g.box('concrete',pt(p,(Ldeck(t)+Rdeck(t))/2,h),Rdeck(t)-Ldeck(t)+5.6,4,3.6,p.yaw,C(0xb7b2a8))
  }
  const cable=s=>{
   const c=x=>Math.min(1,Math.max(0,x))
   if(s<t1)return 4+(top-4)*Math.pow(c((s-z.start)/(t1-z.start)),1.6)
   if(s>t2)return 4+(top-4)*Math.pow(c((z.end-s)/(z.end-t2)),1.6)
   const u=c((s-t1)/(t2-t1));return 6+(top-6)*Math.pow(2*u-1,2)
  }
  for(let s=a;s<b;s+=4){
   const p=frame(s),n=frame(s+4),h1=cable(s),h2=cable(s+4)
   for(const x of [Ldeck(s)-1.2,Rdeck(s)+1.2]){
    g.quad('metal',pt(p,x-.25,h1),pt(p,x+.25,h1),pt(n,x+.25,h2),pt(n,x-.25,h2),COL.steel)
    g.quad('metal',pt(p,x,h1-.25),pt(n,x,h2-.25),pt(n,x,h2+.25),pt(p,x,h1+.25),COL.steel)
    if(s%12===0&&h1>2)g.box('metal',pt(p,x,0),.09,h1,.09,p.yaw,COL.steel)
    if(s%24===0)g.box('glow',pt(p,x,h1+.3),.25,.25,.25,p.yaw,C(0xfff2d8))
   }
  }
 }
}

// ---------- interstate ----------
const GANTRY=[3,4,0,1,5,2]
function highwayFeatures(g,a,b,random,j){
 for(let s=a;s<b;s+=2){
  const p=frame(s),{lo,hi}=lanes(s),L=(lo-.5)*LANE,R=(hi+.5)*LANE,lanesN=hi-lo+1
  if(s%48===0){ // median lights (double arm)
   const x=L-1.8;g.box('paint',pt(p,x,.82),.24,11,.24,p.yaw,COL.pole)
   for(const d of [-1,1]){g.box('paint',pt(p,x+d*1.6,11.7),3.2,.14,.16,p.yaw,COL.pole);g.box('lamp',pt(p,x+d*3,11.6),1,.1,.36,p.yaw);pool(g,s,x+d*3,9)}
  }
  // trees and forest beyond the guardrails, sitting on the terrain
  if(s%6===0)for(const sd of [1,-1]){
   if(random()>.55)continue
   const off=sd>0?R+9+random()*70:L-(lanesN*LANE+12)-random()*70,x=p.x+off*p.cos,z=p.z+off*p.sin,y=height(x,z,false)
   if(y<SEA+.5||Math.abs(y-p.y)>40)continue
   if(probe.d<5)continue
   tree(g,x,y,z,[0,1,6,7,5,8][Math.floor(random()*6)],9+random()*14,random)
  }
 }
 // overhead sign gantry, every 640 m
 const gs=Math.ceil((a-300)/640)*640+300
 if(gs>=a&&gs<b){
  const p=frame(gs),{lo,hi}=lanes(gs),L=(lo-.5)*LANE-1.4,R=(hi+.5)*LANE+3.2
  for(const x of [L,R])g.box('metal',pt(p,x,0),.5,7.6,.5,p.yaw,COL.steel)
  g.box('metal',pt(p,(L+R)/2,6.9),R-L+.6,.5,.5,p.yaw,COL.steel);g.box('metal',pt(p,(L+R)/2,6.1),R-L+.6,.2,.2,p.yaw,COL.steel)
  const k=GANTRY[Math.floor(gs/640)%GANTRY.length]
  g.plane('gantry'+k,pt(frame(gs-.3),(L+R)/2+2,4.6),9.6,3.6,p.yaw)
  g.plane('gantry'+((k+1)%6),pt(frame(gs-.3),L+5.2,4.6),7.2,2.7,p.yaw)
 }
 // overpass: a crossing road bridge every 1.1 km
 const os=Math.ceil((a-520)/1100)*1100+520
 if(os>=a&&os<b){
  const p=frame(os),{lo,hi}=lanes(os),R=(hi+.5)*LANE+6,Lw=(lo-.5)*LANE-(hi-lo+1)*LANE-12,yaw=p.yaw+Math.PI/2,H=7.4
  const mid=(Lw+R)/2,span=R-Lw+60
  g.box('concrete',pt(p,mid,H),span,1.4,13,yaw,C(0xaaa69c))
  g.box('road',pt(p,mid,H+1.4),span,.05,11.4,yaw,null,[span/8,1])
  for(const x of [R+.5,Lw-.5,(lo-.5)*LANE-1.8]){g.box('concrete',pt(p,x,-1),1.6,H+1,9,p.yaw,C(0xaaa69c))}
  for(const e of [-6.2,6.2]){g.box('paint',pt(frame(os+e),mid,H+1.4),span,.9,.35,yaw,COL.barrier)}
  // approach embankments on both sides
  for(const sd of [1,-1]){const x=sd>0?R+30:Lw-30;g.box('paint',pt(p,x,-2),30,H+3.4,13,yaw,C(0x7d7a6e))}
 }
}

// ---------- mountain pass ----------
function mountainFeatures(g,a,b,piece,random){
 for(let s=a;s<b;s+=2){
  const p=frame(s),{lo,hi}=lanes(s),L=(lo-.5)*LANE,R=(hi+.5)*LANE
  // chevrons on the outside of tight bends
  if(s%14===0&&Math.abs(p.bend)>.009){const sd=p.bend>0?-1:1,x=sd>0?R+2.4:L-2.4;g.box('paint',pt(p,x,0),.09,1.9,.09,p.yaw,COL.pole);g.plane(sd>0?'chevron':'chevronL',pt(p,x-sd*.05,1.1),.9,1.1,p.yaw+Math.PI)}
  // forest on the slopes
  for(const sd of [1,-1])verge(g,s,p,sd>0?R+2.6:L-2.6,sd,random,6)
  if(s%4===0)for(const sd of [1,-1]){
   for(let k=0;k<4;k++){
    if(random()>.62)continue
    const off=sd>0?R+5+Math.pow(random(),1.25)*95:L-5-Math.pow(random(),1.25)*95,x=p.x+off*p.cos,z=p.z+off*p.sin,y=height(x,z,false)
    if(y<SEA+.5||probe.d<4.5)continue // never on the road, including the other legs of a switchback
    // stands of one species, with a few tall spires over younger trees
    const stand=Math.sin(x*.013)+Math.sin(z*.011+x*.004),r=random(),kind=stand>.5?[6,7,0][Math.floor(r*3)]:stand<-.7?[5,0,6][Math.floor(r*3)]:[0,6,8,7,5][Math.floor(r*5)]
    tree(g,x,y,z,kind,kind>5?(random()<.3?5+random()*5:11+random()*12):13+random()*14,random)
   }
   if(random()<.25){const off=sd>0?R+3.5+random()*3:L-3.5-random()*3,x=p.x+off*p.cos,z=p.z+off*p.sin,y=height(x,z,false);if(Math.abs(y-p.y)<4&&probe.d>1.5)tree(g,x,y,z,4,1.4+random()*2,random)}
  }
  if(s%180===90){const x=R+2.6;g.box('paint',pt(p,x,0),.08,2.2,.08,p.yaw,COL.pole);g.plane('speed',pt(frame(s-.1),x,1.35),.75,.95,p.yaw)}
 }
 // overlook: a paved lay-by with a stone wall on the outside of the bend, at the piece's midpoint
 if(piece.flags.includes('O')){
  const mid=Math.round((piece.start+piece.end)/2)
  if(mid>=a&&mid<b){
   const p=frame(mid),sd=p.bend>0?-1:1,{lo,hi}=lanes(mid),edge=sd>0?(hi+.5)*LANE+1.15:(lo-.5)*LANE-1.15
   for(let t=-22;t<22;t+=2){
    const u=frame(mid+t),v=frame(mid+t+2),w=14*Math.cos(t/22*Math.PI/2)
    g.quad('road',pt(u,edge,0),pt(u,edge+sd*w,0),pt(v,edge+sd*14*Math.cos((t+2)/22*Math.PI/2),0),pt(v,edge,0),null,1,.25)
    g.box('paint',pt(u,edge+sd*(w+.4),-.4),.7,1.3,2.1,u.yaw,COL.stone)
   }
   for(const t of [-8,6]){const u=frame(mid+t);g.box('paint',pt(u,edge+sd*10,.4),.5,.08,1.8,u.yaw,COL.wood);g.box('paint',pt(u,edge+sd*10,0),.4,.45,.2,u.yaw,COL.wood)}
   const u=frame(mid);g.box('metal',pt(u,edge+sd*12,0),.12,1.2,.12,u.yaw,COL.steel);g.box('metal',pt(u,edge+sd*12,1.2),.18,.18,.5,u.yaw+.4,COL.dark)
   g.box('paint',pt(frame(mid-14),edge+sd*3,0),.12,2.4,.12,u.yaw,COL.pole);g.plane('brand6',pt(frame(mid-14.1),edge+sd*3,2.1),2.6,.5,u.yaw+Math.PI)
  }
 }
}

// ---------- tunnel portals ----------
function tunnelPortals(g,a,b){
 const z=TUNNELS.find(r=>a>=r.start-1&&a<r.end)||zone(a+1)
 for(const [t,dir] of [[z.start,1],[z.end,-1]]){
  if(t<a||t>=b)continue
  const p=frame(t),{lo,hi}=lanes(t),L=(lo-.5)*LANE-1.2,R=(hi+.5)*LANE+1.2,mid=(L+R)/2
  g.box('concrete',pt(p,mid,6.7),R-L+3.6,3.4,2.4,p.yaw,C(0xa9a397))
  for(const x of [L-1,R+1])g.box('concrete',pt(p,x,-.3),2.2,7.4,2.6,p.yaw,C(0xa9a397))
  g.box('glow',pt(frame(t-dir*1.3),mid,7.6),R-L-2,.5,.05,p.yaw,C(0xffd35c))
 }
}
