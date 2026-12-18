import * as T from './lib/three.module.min.js'
import {fleet} from './fleet-spec.js?v=7'
const black=0x15191f,trim=0x30363b,metal=0xbdc4ca,glass=0x17283c,red=0x930719,led=0xff2227,white=0xf3fcff
const tau=2*Math.PI
const finishes=[
 new T.MeshStandardMaterial({vertexColors:true,metalness:.38,roughness:.245}),
 new T.MeshStandardMaterial({vertexColors:true,metalness:.52,roughness:.11,envMapIntensity:1.1}),
 new T.MeshStandardMaterial({vertexColors:true,roughness:.71}),
 new T.MeshStandardMaterial({vertexColors:true,metalness:.69,roughness:.25}),
 new T.MeshBasicMaterial({vertexColors:true})
]
export function buildVehicle(index){
 const [name,paint,width,length,H,B,R,A,Z,da,dz]=fleet[index]
 const truck=name==='truck',van=name==='van',suv=name==='suv',wagon=name==='wagon',fast=name==='fastback',hatch=name==='hatch',sport=fast||name==='crossover',tall=truck||van||suv,long=tall||hatch||wagon||name==='compact'||name==='crossover'
 const W=width/2,L=length/2,low=tall?.226:.149,F=-L+(truck?1:van?.94:.91),D=L-(truck?1.14:van?1:.945)
 const roofW=W-(van?.071:truck?.107:.198),a=A+da,b=Z-dz
 const group=new T.Group(),sets=new Map(),tmp=new T.Color()
 group.name=name
 let axle=null
 const kind=c=>c===paint||c===red?0:c===glass?1:c===metal?3:c===white||c===led?4:2
 function add(g,c){
  const k=axle?axle.key:kind(c)
  let data=sets.get(k)
  if(!data){data={p:[],n:[],i:[],c:[],axle};sets.set(k,data)}
  if(!g.attributes.normal)g.computeVertexNormals()
  const base=data.p.length/3
  data.p.push(...g.attributes.position.array);data.n.push(...g.attributes.normal.array)
  tmp.setHex(c)
  for(let j=0;j<g.attributes.position.count;j++)data.c.push(tmp.r,tmp.g,tmp.b)
  for(const i of g.index.array)data.i.push(i+base)
 }
 function box(c,x,y,z,w,h,l,rx=0,ry=0,rz=0){
  add(new T.BoxGeometry(w,h,l).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z),c)
 }
 function oval(c,x,y,z,w,h,l){
  add(new T.SphereGeometry(1,12,7).scale(w,h,l).translate(x,y,z),c)
 }
 function rod(c,u,v,r){
  const p=new T.Vector3(...u),q=new T.Vector3(...v),dir=q.clone().sub(p),m=q.add(p).multiplyScalar(.5)
  const g=new T.CylinderGeometry(r,r,dir.length(),6,1,true)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()))
  add(g.translate(m.x,m.y,m.z),c)
 }
 function grid(c,rows,flip=false){
  const g=new T.BufferGeometry(),idx=[],m=rows[0].length
  for(let j=1;j<rows.length;j++)for(let i=1;i<m;i++){
   const k=j*m+i
   if(!flip)idx.push(k-m-1,k-1,k,k,k-m,k-m-1)
   else idx.push(k-m-1,k-m,k,k,k-1,k-m-1)
  }
  g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3));add(g,c)
 }
 // Rounded bumpers and shoulder lines. Rings run clockwise as seen from above.
 function ring(y,w,z0,z1,r,sag=0){
  let row=[]
  for(const [xx,zz,i] of [[1,z1,0],[-1,z1,1],[-1,z0,2],[1,z0,3]]){
   for(let j=0;j<=5;j++){
    const t=(i+j/5)*tau/4
    row.push([xx*(w-r)+r*Math.cos(t),y-sag,zz+(i<2?-r:r)+r*Math.sin(t)])
   }
   if(i===0||i===2)row.push([0,y,zz])
   else row.push([xx*w,y-sag,(z1+z0)/2])
  }
  row.push(row[0]);return row
 }
 const tail=L-.07,nose=-L+.078
 grid(black,[ring(low-.018,W-.14,-L+.25,L-.23,.12),ring(low+.032,W-.019,-L+.055,L-.041,.23),ring(low+.159,W,-L+.025,L-.019,.235)])
 grid(paint,[ring(low+.099,W-.045,-L+.112,L-.085,.23),ring(low+.16,W,-L,L,.245),ring(.47+(tall?.101:0),W+.002,-L,L,.24),ring(B-.23,W-.01,nose,tail,.225),ring(B-.115,W,nose,tail,.235),ring(B-.061,W-.014,nose+.016,tail-.012,.245),ring(B-.012,W-.068,nose+.073,tail-.045,.239,.018),ring(B+.006,W-.184,nose+.199,tail-.16,.16,.008),ring(B+.011,.012,-.01,.01,.004)])
 // Cabin perimeter, glazing and roof.
 const bw=W-.055,Tp=H-.078,r=van?.123:.17
 grid(van?paint:glass,[ring(B-.027,bw+.007,A-.015,Z+.018,.19),ring(B+.036,bw,A,Z,.18),ring(Tp-.066,roofW+.023,a-.05,b+.051,r),ring(Tp,roofW,a,b,r)])
 grid(paint,[ring(Tp-.024,roofW+.012,a-.018,b+.023,r),ring(H-.035,roofW-.014,a+.018,b-.028,r),ring(H-.01,roofW-.085,a+.096,b-.093,r-.065),ring(H,.012,(a+b)*.5-.01,(a+b)*.5+.01,.005)])
 if(van){
  grid(glass,[[[-bw+.095,B+.055,A-.018],[bw-.095,B+.055,A-.018]],[[-roofW+.092,Tp-.066,a-.074],[roofW-.092,Tp-.066,a-.074]]])
  box(black,0,1.51,L-.035,.012,1.33,.032)
  for(let h of [1.36,1.94])for(let s of [-1,1])box(trim,s*.878,h,L-.041,.06,.098,.065)
  box(black,.085,1.06,L-.012,.154,.046,.025)
 }
 if(truck){
  box(black,0,B+.017,(Z+tail)/2,width-.18,.044,tail-Z-.1)
  for(let i=0;i<9;i++)box(trim,0,B+.042,Z+.13+i*.158,width-.25,.008,.015)
  box(black,0,B-.129,tail+.01,.284,.063,.018)
 }
 const rr=long&&!truck&&!van
 if(rr){
  box(paint,0,Tp+.061,b+.106,roofW*1.96,.057,.253,.11)
  box(black,0,Tp+.027,b+.156,roofW*1.925,.027,.193,.104)
  rod(black,[-.047,B+.093,Z-.01],[.368,B+.15,Z-.037],.014)
 }
 if(!van)box(led,0,rr?Tp+.018:Tp-.023,b+(rr?.253:.035),.434,.02,.016)
 const rear=tail+.018
 for(const s of [-1,1]){
  const col=van?paint:black
  const sb=s*(bw+.013),st=s*(roofW+.013)
  rod(paint,[s*(bw-.052),B+.016,A+.015],[s*(roofW-.052),Tp,a+.004],.046)
  rod(paint,[s*(bw-.042),B+.01,Z-.019],[s*(roofW-.052),Tp,b-.007],van?.045:truck?.063:.076)
  rod(col,[sb,B+.012,A+.181],[st,Tp,a+.157],.026)
  rod(col,[sb,B+.012,Z-.193],[st,Tp,b-.148],.037)
  const mid=van?-.24:truck?-.205:Math.min(.16,b-.29)
  const sidePt=(t,z)=>[s*(bw+.022+(roofW-bw)*t),B+.029+(Tp-B-.039)*t,z]
  if(van){
   const p=[sidePt(.035,A+.185),sidePt(.035,mid),sidePt(.966,mid),sidePt(.966,a+.142)]
   grid(glass,[[p[0],p[1]],[p[3],p[2]]],s===-1)
   box(trim,s*(W-.043),B+.082,1.26,.013,.023,1.99)
  }
  for(const z of rr&&b>.95?[mid,b-.29]:[mid]){
   rod(black,sidePt(0,z),sidePt(1,z+.034),.047)
   rod(trim,sidePt(0,z+.053),sidePt(1,z+.087),.008)
  }
  rod(tall?black:metal,[sb,B+.016,A+.16],[sb,B+.016,Z-.165],.014)
  rod(paint,[st,Tp,a+.114],[st,Tp,b-.124],.027)
  if((suv||wagon||name==='compact')&&!van){
   for(const z of [a+.24,b-.23])box(black,s*(roofW-.09),H,z,.054,.068,.14)
   rod(trim,[s*(roofW-.09),H+.049,a+.18],[s*(roofW-.09),H+.049,b-.18],.027)
  }
  rod(trim,[s*(W+.002),B-.09,A+.132],[s*(W+.002),B-.09,tail-.245],.006)
  if(!van)rod(black,[s*(W+.003),low+.161,Math.min(D-R-.024,Z-.21)],[s*W,B-.127,Z-.225],.008)
  // Actual inset wheel faces with tire shoulders, split spokes and center caps.
  for(const z of [F,D]){
   const cyl=(c,x,rad,len)=>add(new T.CylinderGeometry(rad,rad,len,28).rotateZ(Math.PI/2).translate(s*x,R,z),c)
   const rim=R*(truck||van?.6:sport?.771:.701)
   cyl(black,W-.086,R,.253)
   cyl(0x0a0b0d,W+.042,R*.963,.012)
   cyl(metal,W+.051,rim,.014);cyl(black,W+.06,rim*.93,.012);cyl(0x565558,W+.068,rim*.735,.008)
   axle={key:5+Number(s>0)*2+Number(z>0),x:s*(W+.079),y:R,z}
   for(let i=0;i<(van?6:5);i++)for(const j of [-1,1]){
    let t=i*tau/(van?6:5)
    rod(metal,[s*(W+.082),R+rim*.19*Math.cos(t),z+rim*.19*Math.sin(t)],[s*(W+.077),R+rim*.963*Math.cos(t+j*.152),z+rim*.963*Math.sin(t+j*.152)],van?.022:.014)
   }
   axle=null
   cyl(metal,W+.084,rim*.26,.019);cyl(trim,W+.097,rim*.127,.012)
   const fender=long&&!wagon&&!hatch?trim:paint
   for(let j=0;j<16;j++){
    const pt=i=>[s*(W+.012),R+(R+.03)*Math.cos((i-8)*.215),z+(R+.03)*Math.sin((i-8)*.215)]
    rod(fender,pt(j),pt(j+1),.021)
   }
  }
  box(trim,s*W,low+.119,(D+F)/2,.04,.079,D-F-2*R)
  for(const z of [A+.185,mid+.002,Z-.201]){
   if(z>D-R-.032&&!truck)continue
   rod(trim,[s*(W+.002),low+.16,z],[s*(W-.004),B-.107,z],.005)
  }
  for(const z of van?[mid-.162,.221]:[mid-.143,Math.min(Z-.27,D-.209)]){
   box(black,s*W,B-.122,z,.021,.035,.166)
   box(van?black:paint,s*(W+.018),B-.112,z,.033,.027,.151)
  }
  const mirrorZ=A+.284
  rod(black,[s*(bw-.098),B-.024,mirrorZ],[s*(W+.084),B+.156,mirrorZ],.038)
  oval(truck||van?black:paint,s*(W+.071),B+.172,mirrorZ,.136,tall?.093:.066,.098)
  oval(glass,s*(W+.078),B+.17,mirrorZ+.07,.116,tall?.072:.053,.036)
  box(black,s*(W-.18),low+.135,L+.009,.232,.058,.027)
  box(red,s*(W-.18),low+.146,L+.025,.191,.023,.013)
  if(!truck&&!van&&!fast){
   oval(metal,s*(W-.313),low+.042,L-.021,.1,.045,.068)
   oval(black,s*(W-.313),low+.042,L+.011,.083,.036,.066)
  }
  // Thin front and rear lens elements with separate running lights.
  const fl=nose-.023
  rod(trim,[s*(W-.283),B-.014,nose+.078],[s*(W-.392),B+.011,A+.007],.006)
  box(black,s*(W-.296),B-.187,fl,.474,.127,.049,0,-s*.129)
  box(metal,s*(W-.294),B-.18,fl-.02,.454,.107,.047,0,-s*.129)
  box(white,s*(W-.292),B-.154,fl-.045,.427,.023,.027,0,-s*.129)
  for(const delta of [-.062,.067])oval(white,s*(W-.31+delta),B-.193,fl-.052+delta*.13,.043,.032,.024)
  box(black,s*(W-.259),low+.199,-L-.003,.291,.085,.032,0,-s*.16)
  box(white,s*(W-.239),low+.207,-L-.021,.128,.016,.021,0,-s*.16)
  if(truck||van){
   const y=truck?B-.289:B-.272,h=truck?.437:.67
   box(black,s*(W-.149),y,rear-.028,.198,h,.116,0,s*.26)
   box(red,s*(W-.149),y,rear+.012,.176,h-.024,.085,0,s*.26)
   for(const u of [-1,1])box(led,s*(W-.139),y+u*h*.231,rear+.059,.124,.033,.021,0,s*.26)
   box(metal,s*(W-.139),y-.064,rear+.053,.122,.046,.025,0,s*.26)
   box(led,s*(W-.093),y,rear+.052,.018,h*.78,.032)
  }else{
   const y=B-(hatch?.158:.177),u=sport?.247:hatch?.443:suv?.461:wagon?.313:.37,v=W-.09
   function lens(c,l,h,dy,dh,depth,tilt){
    const rows=[[],[]]
    for(let j=0;j<=7;j++){
     const t=j/7,x=l+(h-l)*t,Y=y+dy+(t-.4)*tilt,z=rear+depth-.56*Math.max(0,x-W+.268)**1.5
     for(let q=0;q<2;q++)rows[q].push([s*x,Y+(q-.5)*dh*(.55+.45*Math.sin(t*2.16)),z])
    }
    grid(c,rows,s===1)
   }
   const slope=hatch?.117:fast?-.018:suv?.018:wagon?-.016:.049
   lens(black,u-.035,v+.028,0,suv?.209:.161,0,slope)
   lens(red,u-.013,v+.009,.004,suv?.18:.129,.009,slope)
   lens(led,u,v-.004,.034,.026,.016,slope)
   lens(led,u+.094,v-.047,-.028,.016,.016,slope)
   lens(metal,u+.052,v-.146,.001,.012,.018,slope)
   box(red,s*(W-.057),y+slope*.61,L-.212,.094,.094,.228,0,-s*.34)
   if(hatch||suv)box(led,s*(v-.045),y+slope*.54-.012,rear-.007,.025,.132,.034,0,0,-s*.29)
   if(!sport){
    rod(trim,[s*(W-.309),B-.248,tail+.014],[s*(W-.357),low+.225,L+.011],.007)
    rod(trim,[s*(W-.357),low+.225,L+.011],[0,low+.21,L+.011],.006)
   }
   if(wagon||suv||name==='saloon')box(metal,s*.211,B-.254,tail+.022,.433,.016,.022)
  }
 }
 if(sport){
  box(black,0,B-.17,rear+.002,1.064,.084,.021)
  box(led,0,B-.164,rear+.017,1.059,.017,.012)
 }
 box(black,0,low+.01,-L+.046,width-.217,.046,.188)
 oval(metal,0,B-.125,nose-.022,.078,.043,.033)
 oval(black,0,B-.125,nose-.055,.049,.026,.009)
 box(black,0,tall?.664:.502,-L+.002,tall?1.13:.949,tall?.481:.29,.063)
 for(let i=0;i<(tall?6:4);i++)box(tall?metal:trim,0,(tall?.46:.379)+i*.065,-L-.034,tall?1.087:.922,.019,.017)
 const py=truck?.387:van?.732:fast?.397:B-.373,pz=truck?L+.031:van?L-.013:L+.019
 if(truck||van)box(truck?metal:trim,0,.353,L-.023,width-.219,.181,.148)
 if(!truck&&!van&&!fast){
  box(trim,0,py+.104,L-.008,.489,.016,.046)
  for(const sign of [-1,1])rod(trim,[sign*.246,py+.104,L+.012],[sign*.29,py-.081,L+.015],.006)
 }
 box(black,0,py,pz,.433,.181,.062)
 box(0xede7d8,0,py,pz+.035,.378,.139,.012)
 box(0x33548a,0,py+.048,pz+.043,.363,.02,.006)
 for(let i=0;i<6;i++){
  const x=(i-2.5)*.046
  box(black,x-.014,py-.006,pz+.045,.009,.06,.005)
  box(black,x,py+.019,pz+.045,.031,.009,.005)
  box(black,x+.013,py-.002,pz+.045,.009,.037+.019*((index+i)%2),.005)
  if(i%2)box(black,x,py-.028,pz+.045,.03,.008,.005)
 }
 oval(metal,0,truck?.867:B-.214,rear+.025,.063,.031,.018)
 oval(trim,0,truck?.867:B-.214,rear+.039,.041,.019,.009)
 for(const [k,data] of sets){
  const g=new T.BufferGeometry()
  for(const [attr,list] of [['position',data.p],['color',data.c],['normal',data.n]])g.setAttribute(attr,new T.Float32BufferAttribute(list,3))
  g.setIndex(data.i)
  const mesh=new T.Mesh(g,finishes[data.axle?3:k])
  mesh.castShadow=k!==4;mesh.receiveShadow=true;mesh.name='finish'+k
  if(data.axle){
   const {x,y,z}=data.axle
   g.translate(-x,-y,-z);mesh.position.set(x,y,z);mesh.name='spokes'
  }
  group.add(mesh)
 }
 return group
}
