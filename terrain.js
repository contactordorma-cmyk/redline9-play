// Redline Nine — world terrain.
// One heightfield for the whole Grand Loop region (about 14 x 14 km):
//   membrane  a smooth surface through the road heights (Laplace fill on a 32 m grid), so the land
//             between switchback legs slopes naturally and the city stays level with its streets
//   relief    ridged noise scaled by "mountainness" (massifs in the west, hills in the south,
//             almost nothing in the city), faded out near the road
//   road bed  flat under every carriageway (and the oncoming one), blended into the relief
//   water     the harbor bay and the ocean north of it, below sea level
// height(x,z) is exact and cheap enough to place scenery; terrain meshes are streamed as tiles.
import * as T from './lib/three.module.min.js'
import {table,pieceList,lanes,LANE,ZONES} from './route.js?v=1'

export const SEA=-2.6
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}

// ---------- 2D simplex noise ----------
const perm=new Uint8Array(512),grad=[[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]]
{let seed=1337;const p=[...Array(256).keys()];for(let i=255;i>0;i--){seed=(seed*16807)%2147483647;const j=seed%(i+1);[p[i],p[j]]=[p[j],p[i]]}for(let i=0;i<512;i++)perm[i]=p[i&255]}
const F2=.5*(Math.sqrt(3)-1),G2=(3-Math.sqrt(3))/6
export function noise(x,y){
 const s=(x+y)*F2,i=Math.floor(x+s),j=Math.floor(y+s),t=(i+j)*G2,x0=x-i+t,y0=y-j+t
 const i1=x0>y0?1:0,j1=1-i1,x1=x0-i1+G2,y1=y0-j1+G2,x2=x0-1+2*G2,y2=y0-1+2*G2
 const ii=i&255,jj=j&255
 let n=0,q
 let t0=.5-x0*x0-y0*y0;if(t0>0){q=grad[perm[ii+perm[jj]]&7];t0*=t0;n+=t0*t0*(q[0]*x0+q[1]*y0)}
 let t1=.5-x1*x1-y1*y1;if(t1>0){q=grad[perm[ii+i1+perm[jj+j1]]&7];t1*=t1;n+=t1*t1*(q[0]*x1+q[1]*y1)}
 let t2=.5-x2*x2-y2*y2;if(t2>0){q=grad[perm[ii+1+perm[jj+1]]&7];t2*=t2;n+=t2*t2*(q[0]*x2+q[1]*y2)}
 return 70*n
}
function ridged(x,z,oct){
 let a=0,amp=1,f=1/2300,sum=0,w=1
 for(let o=0;o<oct;o++){
  let n=1-Math.abs(noise(x*f+o*17.3,z*f-o*9.1));n*=n*w;w=Math.min(1,n*2)
  a+=n*amp;sum+=amp;amp*=.5;f*=2.03
 }
 return a/sum
}
function fbm(x,z,oct,f0){let a=0,amp=1,f=f0,sum=0;for(let o=0;o<oct;o++){a+=noise(x*f+o*31.7,z*f+o*7.9)*amp;sum+=amp;amp*=.5;f*=2.1}return a/sum}

// ---------- the road corridor: samples every 2 m ----------
const PIECES=pieceList()
const kindOf=s=>{let i=0;while(i<PIECES.length-1&&PIECES[i+1].start<=s)i++;return PIECES[i]}
const N=table.n,STEP=2,M=Math.floor(N/STEP)
const SX=new Float32Array(M),SZ=new Float32Array(M),SY=new Float32Array(M),SR=new Float32Array(M),SF=new Uint8Array(M),SU=new Uint8Array(M)
for(let m=0;m<M;m++){
 const s=m*STEP,p=kindOf(s),Zk=ZONES[p.key],{lo,hi}=lanes(s)
 const left=(lo-.5)*LANE,right=(hi+.5)*LANE,kind=Zk.kind
 // ground the corridor occupies beyond our own carriageway: oncoming lanes, median, sidewalks
 const L=kind==='city'?left-21:kind==='suburb'||kind==='industrial'?left-19:kind==='highway'?left-(4+(hi-lo+1)*LANE+3.5):left-2.2
 const R=kind==='city'||kind==='suburb'||kind==='industrial'?right+7:kind==='highway'?right+4.5:right+2.2
 const c=(L+R)/2,h=table.h[s],cs=Math.cos(h),sn=Math.sin(h)
 SX[m]=table.x[s]+c*cs;SZ[m]=table.z[s]+c*sn;SY[m]=table.y[s]-.32;SR[m]=(R-L)/2
 SF[m]=p.flags.includes('E')||p.flags.includes('B')?1:p.flags.includes('T')?2:0
 SU[m]=Zk.urban?1:0
}

// ---------- grids ----------
let minx=1e9,maxx=-1e9,minz=1e9,maxz=-1e9
for(let m=0;m<M;m++){minx=Math.min(minx,SX[m]);maxx=Math.max(maxx,SX[m]);minz=Math.min(minz,SZ[m]);maxz=Math.max(maxz,SZ[m])}
export const BOUNDS={x0:Math.floor((minx-4200)/64)*64,z0:Math.floor((minz-4200)/64)*64,x1:Math.ceil((maxx+4200)/64)*64,z1:Math.ceil((maxz+4200)/64)*64}
const B=BOUNDS
// Nearest corridor sample for every 16 m cell within reach of the road (REACH = widest blend).
const REACH=150
const NC=16,NW=Math.ceil((B.x1-B.x0)/NC)+1,NH=Math.ceil((B.z1-B.z0)/NC)+1
const near=new Int32Array(NW*NH).fill(-1),nearD=new Float32Array(NW*NH).fill(1e9)
for(let m=0;m<M;m++){
 const cx=(SX[m]-B.x0)/NC,cz=(SZ[m]-B.z0)/NC,r=Math.ceil((SR[m]+REACH+24)/NC)
 for(let j=Math.max(0,Math.floor(cz-r));j<=Math.min(NH-1,Math.ceil(cz+r));j++)for(let i=Math.max(0,Math.floor(cx-r));i<=Math.min(NW-1,Math.ceil(cx+r));i++){
  const dx=B.x0+i*NC-SX[m],dz=B.z0+j*NC-SZ[m],d=Math.hypot(dx,dz)-SR[m],k=j*NW+i
  if(d<nearD[k]){nearD[k]=d;near[k]=m}
 }
}
// Bay and ocean (fixed below sea level in the membrane).
function waterDepth(x,z){
 const e=(cx,cz,rx,rz)=>1-Math.hypot((x-cx)/rx,(z-cz)/rz)
 const w=Math.max(e(3460,-2020,830,640),e(3480,-2900,520,900),smooth(-3300,-4200,z+fbm(x,0,3,1/1900)*520)*2-1+Math.max(0,e(3400,-4200,3800,1400)))
 return w
}
// Massifs and hills: [x, z, radius, height]
const MASSIF=[[-2700,2500,2300,460],[-600,4300,1500,240],[-1200,800,900,150],[-4300,600,3300,720],[-2600,5600,2800,520],[1900,6200,3400,260],[1450,2620,520,60],[7200,1600,2600,300],[-3600,-2600,2600,380]]
function mountainness(x,z){
 let a=7
 for(const [mx,mz,r,h] of MASSIF){const d=Math.hypot(x-mx,z-mz);if(d<r)a=Math.max(a,h*smooth(r,r*.18,d))}
 // the loop's interior: gentle farmland and parkland south of the city
 a=Math.max(a,26*smooth(-400,1400,z)*smooth(5200,3600,x)*smooth(-900,600,x))
 return a
}
// Membrane: Laplace fill through the road heights on a 32 m grid (coarse-to-fine relaxation).
const MC=32,MW=Math.ceil((B.x1-B.x0)/MC)+1,MH=Math.ceil((B.z1-B.z0)/MC)+1
const membrane=new Float32Array(MW*MH)
{
 const fix=new Float32Array(MW*MH),has=new Uint8Array(MW*MH),cnt=new Float32Array(MW*MH)
 for(let m=0;m<M;m+=2){
  if(SF[m]===1)continue
  const i=Math.round((SX[m]-B.x0)/MC),j=Math.round((SZ[m]-B.z0)/MC),k=j*MW+i
  fix[k]+=SF[m]===2?SY[m]+16:SY[m];cnt[k]++;has[k]=1
 }
 let avg=0,n=0
 for(let k=0;k<MW*MH;k++)if(has[k]){fix[k]/=cnt[k];avg+=fix[k];n++}
 avg/=n
 for(let j=0;j<MH;j++)for(let i=0;i<MW;i++){
  const k=j*MW+i,x=B.x0+i*MC,z=B.z0+j*MC
  if(!has[k]&&waterDepth(x,z)>.05){fix[k]=-18;has[k]=1}
 }
 // multigrid-ish: solve coarse, upsample, refine
 const solve=(w,h,f,hs,init,iters)=>{
  let a=init,b=new Float32Array(w*h)
  for(let it=0;it<iters;it++){
   for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=j*w+i
    if(hs[k]){b[k]=f[k];continue}
    let s=0,c=0
    if(i>0){s+=a[k-1];c++}if(i<w-1){s+=a[k+1];c++}if(j>0){s+=a[k-w];c++}if(j<h-1){s+=a[k+w];c++}
    b[k]=s/c
   }
   ;[a,b]=[b,a]
  }
  return a
 }
 const levels=[8,4,2,1]
 let prev=null,pw=0,ph=0,pf=0
 for(const f of levels){
  const w=Math.ceil(MW/f),h=Math.ceil(MH/f),F=new Float32Array(w*h),H=new Uint8Array(w*h),C=new Float32Array(w*h)
  for(let j=0;j<MH;j++)for(let i=0;i<MW;i++){const k=j*MW+i;if(!has[k])continue;const q=Math.floor(j/f)*w+Math.floor(i/f);F[q]+=fix[k];C[q]++;H[q]=1}
  for(let q=0;q<w*h;q++)if(H[q])F[q]/=C[q]
  const init=new Float32Array(w*h)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const q=j*w+i
   if(prev){const pi=Math.min(pw-1,Math.floor(i*f/pf)),pj=Math.min(ph-1,Math.floor(j*f/pf));init[q]=prev[pj*pw+pi]}else init[q]=avg
  }
  prev=solve(w,h,F,H,init,f===8?420:f===1?90:140);pw=w;ph=h;pf=f
 }
 membrane.set(prev)
}
const bil=(g,w,h,c,x,z)=>{
 const fx=Math.min(w-1.001,Math.max(0,(x-B.x0)/c)),fz=Math.min(h-1.001,Math.max(0,(z-B.z0)/c)),i=Math.floor(fx),j=Math.floor(fz),u=fx-i,v=fz-j,k=j*w+i
 return (g[k]*(1-u)+g[k+1]*u)*(1-v)+(g[k+w]*(1-u)+g[k+w+1]*u)*v
}

// Nearest corridor sample around (x,z): exact distance to the 2 m samples near the cell's candidate.
// Inside a corridor the sample whose centreline is closest wins, so a wide stretch (a city street)
// cannot claim the ground of the narrower piece that follows it; outside, the nearest edge wins.
export const probe={d:1e9,m:-1}
function nearest(x,z){
 probe.d=1e9;probe.m=-1
 let best=1e9
 const fx=(x-B.x0)/NC,fz=(z-B.z0)/NC,i0=Math.floor(fx),j0=Math.floor(fz)
 for(let j=j0;j<=j0+1;j++)for(let i=i0;i<=i0+1;i++){
  if(i<0||j<0||i>=NW||j>=NH)continue
  const c=near[j*NW+i];if(c<0)continue
  for(let o=-12;o<=12;o++){
   const m=(c+o+M)%M,e=Math.hypot(x-SX[m],z-SZ[m]),d=e-SR[m]
   const score=d<0?e-1e6:d
   if(score<best){best=score;probe.d=d;probe.m=m}
  }
 }
 return probe
}
// Full terrain height at (x,z). Also reports how urban the spot is (for the ground shader).
const info={urban:0,bed:0,water:0}
export function height(x,z,detail=true){
 const base=bil(membrane,MW,MH,MC,x,z)
 const A=mountainness(x,z)
 // broad valleys, sharp ridges; the warp keeps ranges from lining up on the noise grid
 const wx=x+fbm(x,z,2,1/3100)*700,wz=z+fbm(z,x,2,1/3100)*700,r=ridged(wx,wz,detail?6:4)
 let relief=A*(Math.pow(r,1.7)*1.5-.05)+(detail?fbm(x,z,3,1/55)*Math.min(4,A*.04+.6):0)
 const w=waterDepth(x,z)
 const n=nearest(x,z),natural=base+relief
 let h=natural,urban=0,bed=0
 if(n.m>=0){
  const flag=SF[n.m],y=SY[n.m]
  urban=SU[n.m]*smooth(160,40,n.d)
  if(flag===1)h=base+relief*smooth(0,60,n.d) // under a deck or a bridge: open ground, relief eases off near the piers
  else if(flag===2)h=Math.max(natural,y+12-Math.max(0,n.d)*.75) // tunnels always have rock or earth above, sloping away
  else{
   // the road bed is flat; cut and fill slopes run out to the natural ground, which itself only
   // reaches full relief well away from the road (switchbacks sit on an open mountainside)
   const near=base+relief*smooth(2,Math.min(REACH,60+A*.5),n.d)
   h=y+(near-y)*smooth(2,22+Math.min(40,A*.12),n.d);bed=1-smooth(0,3,n.d)}
 }
 if(w>0)h=h+(Math.min(h,SEA-1-w*16)-h)*smooth(0,.12,w)
 else h=Math.max(h,SEA+1.1) // no stray inland ponds; the bay and the ocean are the only water
 info.bed=bed
 info.urban=urban;info.water=w
 return h
}
export const lastInfo=info

// ---------- meshes ----------
// A tile of `size` metres with `seg` quads per side, plus a skirt that hides LOD cracks.
export function tileGeometry(x0,z0,size,seg){
 const n=seg+1,cell=size/seg,pos=[],uvs=[],urb=[],idx=[]
 const H=new Float32Array(n*n)
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=x0+i*cell,z=z0+j*cell,h=height(x,z,cell<=8)
  H[j*n+i]=h;pos.push(x,h,z);urb.push(info.urban,info.bed,info.water)
 }
 for(let j=0;j<seg;j++)for(let i=0;i<seg;i++){const a=j*n+i;idx.push(a,a+n,a+1,a+1,a+n,a+n+1)}
 // skirt
 const ring=[];for(let i=0;i<n;i++)ring.push(i);for(let j=1;j<n;j++)ring.push(j*n+seg);for(let i=seg-1;i>=0;i--)ring.push(seg*n+i);for(let j=seg-1;j>0;j--)ring.push(j*n)
 const base=pos.length/3
 for(const k of ring){pos.push(pos[k*3],pos[k*3+1]-Math.max(6,cell*.9),pos[k*3+2]);urb.push(urb[k*3],urb[k*3+1],urb[k*3+2])}
 for(let r=0;r<ring.length;r++){const a=ring[r],b=ring[(r+1)%ring.length],c=base+r,d=base+(r+1)%ring.length;idx.push(a,b,c,b,d,c)}
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('land',new T.Float32BufferAttribute(urb,3))
 g.setIndex(idx);g.computeVertexNormals()
 g.computeBoundingSphere()
 return g
}

// Ground shader: grass and earth on gentle slopes, rock on steep ones, snow on the summits,
// mown parkland in the city, wet sand at the shoreline. World-space texturing, no tiling seams.
// Shared by every terrain material, so weather changes reach the streamed tiles and the far mesh.
export const terrainUniforms={uWet:{value:0}}
export function terrainMaterial(tex,hole=null){
 const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.94,metalness:0})
 m.customProgramCacheKey=()=>hole?'terrain-far':'terrain'
 m.onBeforeCompile=sh=>{
  sh.uniforms.tGrass={value:tex.grass};sh.uniforms.tRock={value:tex.rock};
  sh.uniforms.tG2={value:tex.grass2};sh.uniforms.tGN={value:tex.grassN};sh.uniforms.tR2={value:tex.rock2};sh.uniforms.tRN={value:tex.rockN};sh.uniforms.tGv={value:tex.gravel}
 sh.uniforms.uWet=terrainUniforms.uWet
  if(hole)sh.uniforms.uHole=hole
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 land;\nvarying vec3 vLand;\nvarying vec3 vW;\nvarying vec3 vN;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvLand=land;vW=(modelMatrix*vec4(position,1.)).xyz;vN=normalize(mat3(modelMatrix)*normal);')
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
uniform sampler2D tGrass,tRock,tG2,tGN,tR2,tRN,tGv;uniform float uWet;${hole?'uniform vec4 uHole;':''}
varying vec3 vLand;varying vec3 vW;varying vec3 vN;
float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}`)
  .replace('#include <map_fragment>',`
  ${hole?'if(max(abs(vW.x-uHole.x),abs(vW.z-uHole.y))<uHole.z)discard;':''}
  vec3 n=normalize(vN);float slope=1.-n.y;
  vec2 wp=vW.xz;
  float big=vn(wp*.004)*.6+vn(wp*.017)*.3+vn(wp*.09)*.1;
  vec3 grass=texture2D(tGrass,wp*.045).rgb*mix(vec3(.78,.86,.62),vec3(1.05,1.,.78),big);
  grass=mix(grass,texture2D(tGrass,wp*.0071).rgb*vec3(.86,.9,.7),.38);
  // close ground: moss, short grass and stones; two scales so the tile never shows
  float nearK=1.-smoothstep(60.,420.,distance(vW,cameraPosition));
  vec3 g2=texture2D(tG2,wp*.11).rgb;g2=mix(g2,texture2D(tG2,wp.yx*.037+.3).rgb,.4);
  float gl=dot(g2,vec3(.3,.6,.1));
  vec3 alpine=mix(vec3(gl),g2,.62)*mix(vec3(.46,.86,.44),vec3(.82,1.02,.62),big);
  grass=mix(alpine,grass*vec3(.72,.86,.6),vLand.x);
  vec3 earth=mix(vec3(.36,.30,.22),vec3(.47,.40,.30),vn(wp*.21));
  vec3 rx=texture2D(tRock,vW.zy*.035).rgb,rz=texture2D(tRock,vW.xy*.035).rgb,ry=texture2D(tRock,wp*.035).rgb;
  rx=mix(rx,texture2D(tR2,vW.zy*.013).rgb,.5);rz=mix(rz,texture2D(tR2,vW.xy*.013).rgb,.5);ry=mix(ry,texture2D(tR2,wp*.013).rgb,.5);
  vec3 an=abs(n);vec3 rock=(rx*an.x+rz*an.z+ry*an.y)/(an.x+an.y+an.z);rock=mix(vec3(dot(rock,vec3(.33))),rock,.45)*vec3(.94,.93,.95)*(.7+.5*vn(vec2(vW.x+vW.z,vW.y*2.6)*.02));
  float rockMix=smoothstep(.36,.6,slope+big*.18-.09);
  vec3 col=mix(grass,earth,smoothstep(.18,.36,slope)*.7);
  col=mix(col,rock,rockMix);
  float snow=smoothstep(255.,330.,vW.y+big*60.)*smoothstep(.62,.35,slope);
  col=mix(col,vec3(.72,.75,.80),snow*.9);
  vec3 park=mix(vec3(.30,.40,.20),vec3(.42,.46,.30),vn(wp*.06))*texture2D(tGrass,wp*.12).rgb*1.6;
  col=mix(col,park,vLand.x*.85);
  col=mix(col,texture2D(tGv,wp*.4).rgb*vec3(.82,.79,.74),vLand.y*smoothstep(.1,.75,vLand.y+(vn(wp*1.3)-.5)*.7));
  float shore=smoothstep(${(SEA+2.4).toFixed(1)},${(SEA-.4).toFixed(1)},vW.y);
  col=mix(col,vec3(.52,.47,.38),shore);
  col=mix(col,col*.55,uWet*(1.-rockMix*.4));
  diffuseColor.rgb*=col;`)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  {float nd=1.-smoothstep(40.,260.,distance(vW,cameraPosition));
   if(nd>0.||rockMix>.01){
    vec3 a=texture2D(tGN,wp*.11).xyz*2.-1.,wn=normalize(vN);
    vec3 q=abs(wn);q/=q.x+q.y+q.z;
    vec3 tx=texture2D(tRN,vW.zy*.05).xyz*2.-1.,tz=texture2D(tRN,vW.xy*.05).xyz*2.-1.,tt=texture2D(tRN,vW.zy*.012).xyz*2.-1.,tu=texture2D(tRN,vW.xy*.012).xyz*2.-1.;
    vec3 rockN=vec3(0.,tx.y+tt.y*1.4,tx.x+tt.x*1.4)*q.x+vec3(tz.x+tu.x*1.4,tz.y+tu.y*1.4,0.)*q.z;
    wn=normalize(wn+vec3(a.x,0.,-a.y)*.9*nd*(1.-rockMix)+rockN*1.1*rockMix);
    normal=normalize((viewMatrix*vec4(wn,0.)).xyz);
   }}`)
  .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.55,uWet*.8);roughnessFactor=mix(roughnessFactor,.78,smoothstep(.36,.6,1.-normalize(vN).y));')
 }
 return m
}
