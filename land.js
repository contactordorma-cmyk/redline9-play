// Redline Nine — the land around the Grand Loop: streamed terrain, the bay, the distant road and
// the city skyline. Everything here is real geometry, so mountains, the bridge and the towers are
// visible kilometres away (the far plane is 9 km; aerial perspective comes from atmos.js fog).
import * as T from './lib/three.module.min.js'
import {height,tileGeometry,terrainMaterial,BOUNDS,SEA,lastInfo,noise} from './terrain.js?v=2'
import {frame,LOOP,zone,pieceList,lanes,LANE,ZONES} from './route.js?v=1'

const TILE=256
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}

// ---------- building facades ----------
// World-space procedural facades: a window grid that stays aligned on any rotated box, curtain-wall
// reflections from the environment probe, and offices lit at night (uNight 0..1).
export function facadeMaterial(kind){
 const tint=[[.55,.68,.78],[.62,.66,.58],[.74,.62,.48],[.78,.76,.72],[.58,.42,.36]][kind]
 const m=new T.MeshStandardMaterial({color:new T.Color(...tint),roughness:kind<3?.16:.62,metalness:kind<3?.55:.05})
 m.userData.night={value:0}
 m.onBeforeCompile=sh=>{
  sh.uniforms.uNight=m.userData.night
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vFw;varying vec3 vFn;')
   .replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n{vec4 wp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp=instanceMatrix*wp;\n#endif\nvFw=(modelMatrix*wp).xyz;vec3 nn=normal;\n#ifdef USE_INSTANCING\nnn=mat3(instanceMatrix)*nn;\n#endif\nvFn=normalize(mat3(modelMatrix)*nn);}')
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
uniform float uNight;varying vec3 vFw;varying vec3 vFn;
float fh(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}`)
  .replace('#include <map_fragment>',`
  vec3 fn=normalize(vFn);float roof=step(.7,fn.y);
  vec2 tg=normalize(vec2(-fn.z,fn.x)+1e-5);float u=dot(vFw.xz,tg);float v=vFw.y;
  float colW=${kind===4?'2.6':kind===3?'3.4':'3.1'},flH=${kind===4?'3.1':'3.7'};
  vec2 cell=vec2(floor(u/colW),floor(v/flH));vec2 f=vec2(fract(u/colW),fract(v/flH));
  float win=${kind<3?'step(.06,f.x)*step(f.x,.97)*step(.1,f.y)*step(f.y,.93)':'step(.22,f.x)*step(f.x,.8)*step(.28,f.y)*step(f.y,.82)'};
  float bld=fh(floor(vFw*.025+.5)*vec3(1.,0.,1.));
  float lit=step(.6+bld*.18,fh(vec3(cell,bld*91.)))*step(4.,v); // a quarter to two fifths of offices still lit
  vec3 wall=diffuseColor.rgb*${kind<3?'.55':'1.0'};
  vec3 glass=${kind<3?'diffuseColor.rgb*vec3(.55,.62,.7)':'vec3(.10,.13,.16)'};
  vec3 col=mix(wall,glass,win*(1.-roof));
  col=mix(col,vec3(.16,.16,.17),roof);
  // ground floor: shop fronts
  float shop=step(v,4.2)*step(.4,v)*(1.-roof);col=mix(col,vec3(.08,.09,.1),shop*.8);
  diffuseColor.rgb=col;
  float winMask=win*(1.-roof);`)
  .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.07,winMask*'+(kind<3?'1.':'.8')+');')
  .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,'+(kind<3?'.85':'.3')+',winMask);')
  .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
  vec3 warm=mix(vec3(1.,.78,.5),vec3(.8,.9,1.),fh(vec3(cell.yx,bld)));
  totalEmissiveRadiance+=warm*lit*winMask*uNight*(.16+fh(vec3(cell,3.))*.3)*(.75+.25*f.y);
  // shop fronts: glazing split by mullions, a lit sign band on top, some closed for the night
  float mull=step(.06,fract(u/1.7))*step(fract(u/1.7),.96)*step(.7,v)*step(v,3.3),band=step(3.45,v)*step(v,4.1);
  vec3 shopCol=mix(vec3(1.,.7,.42),vec3(.75,.85,1.),step(.6,fh(vec3(cell.x,1.,bld))));
  totalEmissiveRadiance+=shopCol*(mull*.34+band*.55)*shop*uNight*step(.4,fh(vec3(cell.x,0.,bld)));`)
 }
 return m
}

export class Land{
 constructor(scene,tex){
  this.scene=scene
  this.tex=tex
  this.mat=terrainMaterial(tex)
  this.tiles=new Map()
  this.group=new T.Group();scene.add(this.group)
  this.cam=new T.Vector2(1e9,1e9)
  this.queue=[]
  this.facades=[0,1,2,3,4].map(facadeMaterial)
  this.buildFar()
  this.buildWater(tex)
  this.buildRibbon()
  this.buildSkyline()
 }
 // The whole region at 64 m: everything beyond the streamed tiles. Fragments over streamed tiles
 // are discarded so the two never overlap.
 buildFar(){
  const B=BOUNDS,c=64,w=Math.round((B.x1-B.x0)/c),h=Math.round((B.z1-B.z0)/c)
  const pos=new Float32Array((w+1)*(h+1)*3),land=new Float32Array((w+1)*(h+1)*3),idx=[]
  this.heights=new Float32Array((w+1)*(h+1));this.hw=w+1;this.hc=c
  for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
   const x=B.x0+i*c,z=B.z0+j*c,y=height(x,z,false),k=j*(w+1)+i
   pos.set([x,y,z],k*3);land.set([lastInfo.urban,lastInfo.bed,lastInfo.water],k*3);this.heights[k]=y
  }
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const a=j*(w+1)+i;idx.push(a,a+w+1,a+1,a+1,a+w+1,a+w+2)}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('land',new T.BufferAttribute(land,3))
  geo.setIndex(idx);geo.computeVertexNormals()
  this.hole={value:new T.Vector4(0,0,-1,0)}
  this.farMat=terrainMaterial(this.tex,this.hole)
  this.far=new T.Mesh(geo,this.farMat);this.far.frustumCulled=false;this.far.receiveShadow=false
  this.scene.add(this.far)
 }
 ground(x,z){return height(x,z,true)}
 // Bay and ocean: only where the land actually dips below sea level (keeps the far shoreline free
 // of depth fighting with low ground inland).
 buildWater(tex){
  const B=BOUNDS,c=this.hc,w=this.hw-1,rows=this.heights.length/this.hw-1,pos=[],idx=[]
  for(let j=0;j<rows;j++)for(let i=0;i<w;i++){
   const k=j*this.hw+i,H=this.heights
   if(Math.min(H[k],H[k+1],H[k+this.hw],H[k+this.hw+1])>SEA+.6)continue
   const n=pos.length/3,x=B.x0+i*c,z=B.z0+j*c
   pos.push(x,SEA,z,x+c,SEA,z,x,SEA,z+c,x+c,SEA,z+c);idx.push(n,n+2,n+1,n+1,n+2,n+3)
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals()
  const nm=document.createElement('canvas');nm.width=nm.height=256
  {const g=nm.getContext('2d'),img=g.createImageData(256,256)
   for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const e=(a,b)=>noise(a/18,b/18)*.6+noise(a/7,b/7)*.3+noise(a/3,b/3)*.1
    const dx=e(x+1,y)-e(x-1,y),dy=e(x,y+1)-e(x,y-1),k=(y*256+x)*4
    img.data[k]=128+dx*90;img.data[k+1]=128+dy*90;img.data[k+2]=255;img.data[k+3]=255
   }g.putImageData(img,0,0)}
  const normal=new T.CanvasTexture(nm);normal.wrapS=normal.wrapT=T.RepeatWrapping
  this.waterMat=new T.MeshStandardMaterial({color:0x0f2f38,roughness:.06,metalness:.0,normalMap:normal,normalScale:new T.Vector2(.35,.35)})
  this.waterMat.onBeforeCompile=sh=>{
   sh.uniforms.uTime=this.waterTime={value:0}
   sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vWp;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xz;')
   sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uTime;varying vec2 vWp;')
    .replace('#include <normal_fragment_maps>',`
     vec3 n1=texture2D(normalMap,vWp*.021+vec2(uTime*.011,uTime*.006)).xyz*2.-1.;
     vec3 n2=texture2D(normalMap,vWp*.057-vec2(uTime*.017,-uTime*.009)).xyz*2.-1.;
     vec3 mapN=normalize(vec3((n1.xy+n2.xy)*normalScale,1.));
     normal=normalize(tbn*mapN);`)
  }
  this.water=new T.Mesh(geo,this.waterMat);this.water.frustumCulled=false;this.water.receiveShadow=true
  this.water.userData.noAO=true
  this.scene.add(this.water)
 }
 // The road beyond the detailed scenery: a plain carriageway ribbon around the whole loop, hidden
 // near the camera where the full road is built.
 buildRibbon(){
  const pos=[],idx=[]
  for(let s=0;s<=LOOP;s+=8){
   const f=frame(s),{lo,hi}=lanes(s),z=zone(s),w2=z.kind==='highway'?(hi-lo+1)*LANE+6:z.urban&&z.kind!=='elevated'&&z.kind!=='bridge'?14:0
   const l=(lo-.5)*LANE-1.2-w2,r=(hi+.5)*LANE+1.2,y=f.y-.4
   pos.push(f.x+l*f.cos,y,f.z+l*f.sin,f.x+r*f.cos,y,f.z+r*f.sin)
   if(s>0){const n=pos.length/3;idx.push(n-4,n-2,n-3,n-3,n-2,n-1)}
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({color:0x2b2d31,roughness:.8})
  mat.onBeforeCompile=sh=>{
   sh.uniforms.uNear=this.ribbonNear={value:new T.Vector3(0,0,260)}
   sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vRp;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvRp=(modelMatrix*vec4(transformed,1.)).xz;')
   sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 uNear;varying vec2 vRp;').replace('void main() {','void main() {\n if(distance(vRp,uNear.xy)<uNear.z)discard;')
  }
  this.ribbon=new T.Mesh(geo,mat);this.ribbon.frustumCulled=false;this.ribbon.userData.noAO=true
  this.scene.add(this.ribbon)
 }
 // Distant towers: downtown's skyline, midtown along the skyway, low blocks toward the suburbs.
 // Kept 130 m clear of the corridor, where each road chunk builds its own detailed buildings.
 buildSkyline(){
  const rnd=(()=>{let s=9137;return()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)})()
  const spots=[[-120,-1100,1500,230],[2300,-1350,1100,120],[1100,-2300,900,160],[4300,400,1500,28],[3400,2300,900,24],[800,-200,900,60]]
  const box=new T.BoxGeometry(1,1,1);box.translate(0,.5,0)
  const per=[[],[],[],[],[]],m4=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler()
  // nearest-road test from a coarse sample of the loop
  const pts=[];for(let s=0;s<LOOP;s+=24){const f=frame(s);pts.push([f.x,f.z])}
  const clear=(x,z,r)=>{for(const p of pts)if((p[0]-x)**2+(p[1]-z)**2<r*r)return false;return true}
  for(const [cx,cz,R,H] of spots){
   const n=Math.round(R*R/9000)
   for(let i=0;i<n;i++){
    const a=rnd()*Math.PI*2,r=Math.sqrt(rnd())*R,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r
    if(!clear(x,z,130))continue
    const g=height(x,z,false);if(g<SEA+.8)continue
    const core=1-r/R,h=Math.max(9,H*(.25+.75*core*core)*(.45+rnd()*.9))
    const w=H>100?24+rnd()*26:16+rnd()*22,d=w*(.7+rnd()*.6)
    e.set(0,Math.round(rnd()*4)*Math.PI/8,0);q.setFromEuler(e)
    m4.compose(new T.Vector3(x,g-2,z),q,new T.Vector3(w,h+2,d))
    per[H>100?Math.floor(rnd()*3):3+Math.floor(rnd()*2)].push(m4.clone())
   }
  }
  this.skyline=per.map((list,k)=>{
   const im=new T.InstancedMesh(box,this.facades[k],Math.max(1,list.length))
   list.forEach((m,i)=>im.setMatrixAt(i,m));im.count=list.length
   im.castShadow=false;im.receiveShadow=true;im.computeBoundingSphere()
   this.scene.add(im);return im
  })
  this.towers=per.reduce((a,l)=>a+l.length,0)
 }
 setNight(k){for(const m of this.facades)m.userData.night.value=k}
 // Stream terrain tiles around the camera: 4 m detail in the 3x3 tiles around it, 16 m out to
 // four tiles, the 64 m far mesh beyond.
 update(x,z,t,sync=false){
  if(this.waterTime)this.waterTime.value=t
  if(this.ribbonNear)this.ribbonNear.value.set(x,z,260)
  const B=BOUNDS,ti=Math.floor((x-B.x0)/TILE),tj=Math.floor((z-B.z0)/TILE)
  if(ti!==this.ti||tj!==this.tj){
   this.ti=ti;this.tj=tj
   const want=new Map()
   for(let j=tj-4;j<=tj+4;j++)for(let i=ti-4;i<=ti+4;i++){
    const r=Math.max(Math.abs(i-ti),Math.abs(j-tj)),seg=r<=1?64:16
    want.set(i+','+j+','+seg,{i,j,seg,r})
   }
   for(const [key,tile] of this.tiles)if(!want.has(key)){this.group.remove(tile);tile.geometry.dispose();this.tiles.delete(key)}
   this.queue=[...want.entries()].filter(([k])=>!this.tiles.has(k)).sort((a,b)=>a[1].r-b[1].r)
   if(this.hole)this.hole.value.set(B.x0+(ti+.5)*TILE,B.z0+(tj+.5)*TILE,TILE*4.5,0)
  }
  // build a few tiles per frame (all at once while loading)
  let budget=sync?1e9:12
  while(this.queue.length&&budget>0){
   const [key,{i,j,seg,r}]=this.queue.shift()
   const B=BOUNDS,mesh=new T.Mesh(tileGeometry(B.x0+i*TILE,B.z0+j*TILE,TILE,seg),this.mat)
   mesh.receiveShadow=true;mesh.castShadow=r<=1
   this.group.add(mesh);this.tiles.set(key,mesh)
   budget-=seg===64?8:1
  }
 }
}
