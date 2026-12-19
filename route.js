// Redline Nine — the Grand Loop.
// One continuous, closed road (about 24 km) through the city, the interstate and a mountain pass.
// Everything that used to assume "the road runs along −z" now reads this table:
//   s       arc length in metres along the road (unbounded; wraps every LOOP metres)
//   frame() position, heading, slope and curvature at s
//   lanes() which lane slots are open at s (slot k sits at lateral offset k*LANE)
//   zone()  the district at s (name, kind, urban, tunnel / elevated / bridge flags)
// Heading convention: forward = (sin h, −cos h) in world x/z, so h=0 drives toward −z and a
// positive curvature turns right (toward +x). Lateral offsets are measured to the right.
export const LANE=3.8
const TAU=Math.PI*2,rad=Math.PI/180
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)

export const ZONES={
 downtown:{name:'DOWNTOWN',kind:'city',urban:true},
 harbor:{name:'HARBOR TUNNEL',kind:'city',urban:true,tunnel:true},
 skyway:{name:'MIDTOWN SKYWAY',kind:'elevated',urban:true},
 bridge:{name:'BAY BRIDGE',kind:'bridge',urban:true},
 suburbs:{name:'WESTWOOD',kind:'suburb',urban:true},
 industrial:{name:'IRONWORKS',kind:'industrial',urban:true},
 interstate:{name:'INTERSTATE 9',kind:'highway',urban:false},
 pass:{name:'REDLINE PASS',kind:'mountain',urban:false},
 summit:{name:'SUMMIT TUNNEL',kind:'mountain',urban:false,tunnel:true},
 descent:{name:'CANYON EXPRESSWAY',kind:'highway',urban:false},
}
// [zone, length m, turn deg, lowest lane slot, highest lane slot, elevation at end m, flags]
// flags: X city intersections · E elevated deck · B bridge deck · T tunnel · O overlook · C closure straight
const PIECES=[
 ['downtown',700,0,-1,1,3,'X'],
 ['downtown',560,10,-1,1,3,'X'],
 ['downtown',560,-10,-1,1,4,'X'],
 ['downtown',320,90,-1,1,4,''],
 ['downtown',600,0,-1,1,2,'X'],
 ['downtown',180,0,-1,1,1,''],
 ['harbor',230,3,-1,1,-7,'T'],
 ['harbor',230,3,-1,1,1,'T'],
 ['skyway',220,0,-1,2,5,''],
 ['skyway',700,18,-1,2,15,'E'],
 ['skyway',600,-18,-1,2,18,'E'],
 ['bridge',640,0,-1,2,31,'B'],
 ['bridge',640,0,-1,2,13,'B'],
 ['suburbs',360,90,-1,1,7,''],
 ['suburbs',900,-14,-1,1,10,'X'],
 ['suburbs',900,14,-1,1,14,'X'],
 ['suburbs',1600,0,-1,1,12,'X'],
 ['industrial',1000,0,-1,1,8,''],
 ['industrial',600,10,-1,1,6,''],
 ['industrial',460,80,-1,1,8,''],
 ['interstate',300,0,-2,2,10,''],
 ['interstate',1100,18,-2,2,20,''],
 ['interstate',900,-18,-2,2,32,''],
 ['interstate',340,0,-2,2,36,'T'],
 ['interstate',1100,-6,-2,2,44,''],
 ['interstate',500,0,-2,2,50,'C'],
 ['pass',520,10,-1,0,74,''],
 ['pass',460,-10,-1,0,100,''],
 ['pass',260,180,-1,0,116,'O'],
 ['pass',520,0,-1,0,148,''],
 ['pass',260,-180,-1,0,164,'O'],
 ['pass',520,0,-1,0,196,''],
 ['pass',260,180,-1,0,212,'O'],
 ['pass',460,-60,-1,0,222,'O'],
 ['summit',380,0,-1,0,214,'T'],
 ['pass',560,-30,-1,0,170,''],
 ['descent',700,50,-1,2,110,''],
 ['descent',700,-50,-1,2,60,''],
 ['descent',300,0,-1,2,24,'C'],
 ['downtown',300,0,-1,1,3,'X'],
]

const STEP=1 // table resolution (m)
function integrate(pieces){
 let s=0,h=0,x=0,z=0
 const out=[]
 for(const p of pieces){
  const [,len,turn]=p,n=Math.round(len/STEP)
  for(let i=0;i<n;i++){
   const t=(i+.5)/n,k=turn*rad/len*(1-Math.cos(TAU*t))
   const hm=h+k*STEP*.5
   x+=Math.sin(hm)*STEP;z-=Math.cos(hm)*STEP;h+=k*STEP;s+=STEP
  }
  out.push({s,h,x,z})
 }
 return {x,z,h,s,out}
}
// Close the loop: total turning is exactly one revolution, then the two straights marked C absorb
// the leftover offset (solve a 2x2 system for their extra length).
function close(pieces){
 const sum=pieces.reduce((a,p)=>a+p[2],0)
 // the last ordinary bend takes the rounding
 const fix=pieces.map((p,i)=>i).filter(i=>pieces[i][2]&&Math.abs(pieces[i][2])<120&&!pieces[i][6].includes('C')).pop()
 pieces[fix][2]-=sum-360
 const idx=pieces.map((p,i)=>p[6].includes('C')?i:-1).filter(i=>i>=0)
 if(idx.length!==2)throw Error('route: exactly two closure straights expected')
 for(let iter=0;iter<6;iter++){
  const end=integrate(pieces)
  if(Math.hypot(end.x,end.z)<.05)break
  // heading of each closure straight
  const dir=idx.map(i=>{const a=i?end.out[i-1].h:0;return [Math.sin(a),-Math.cos(a)]})
  const [a,b]=dir,det=a[0]*b[1]-a[1]*b[0]
  const ex=-end.x,ez=-end.z
  const la=(ex*b[1]-ez*b[0])/det,lb=(a[0]*ez-a[1]*ex)/det
  pieces[idx[0]][1]+=la;pieces[idx[1]][1]+=lb
 }
}

const pieces=PIECES.map(p=>[...p])
close(pieces)
for(const p of pieces)if(!(p[1]>=60))throw Error('route: closure needs a negative straight ('+p[0]+' '+p[1].toFixed(0)+' m)')
// round every piece to whole metres (keeps lap length an integer) and re-close the remainder
for(const p of pieces)p[1]=Math.round(p[1])
const RAW=pieces.reduce((a,p)=>a+p[1],0)
const RX=new Float64Array(RAW+1),RZ=new Float64Array(RAW+1),RH=new Float64Array(RAW+1),RK=new Float32Array(RAW+1),RY=new Float32Array(RAW+1)
const START=new Float64Array(pieces.length+1)
{
 let s=0,h=0,x=0,z=0,j=0
 pieces.forEach((p,pi)=>{
  START[pi]=s
  const [,len,turn]=p
  for(let i=0;i<len;i++,j++){
   const t=(i+.5)/len,k=turn*rad/len*(1-Math.cos(TAU*t))
   RX[j]=x;RZ[j]=z;RH[j]=h;RK[j]=k
   const hm=h+k*.5
   x+=Math.sin(hm);z-=Math.cos(hm);h+=k;s++
  }
 })
 START[pieces.length]=s
 // distribute the sub-metre closure error along the lap so the seam is invisible
 const ex=x,ez=z,eh=h-TAU
 for(let i=0;i<RAW;i++){const f=i/RAW;RX[i]-=ex*f;RZ[i]-=ez*f;RH[i]-=eh*f}
 RX[RAW]=RX[0];RZ[RAW]=RZ[0];RH[RAW]=RH[0]+TAU;RK[RAW]=RK[0]
}
// Elevation: monotone cubic through the piece-end heights (no overshoot, continuous grade).
{
 const n=pieces.length,S=[],V=[]
 for(let i=0;i<=n;i++){S.push(START[i]);V.push(i===0?pieces[n-1][5]:pieces[i-1][5])}
 const d=[],m=[]
 for(let i=0;i<n;i++)d.push((V[i+1]-V[i])/(S[i+1]-S[i]))
 // Fritsch–Carlson tangents (harmonic mean of neighbouring grades, zero at a crest or dip)
 for(let i=0;i<=n;i++){const a=d[(i-1+n)%n],b=d[i%n];m[i]=a*b<=0?0:2/(1/a+1/b)}
 for(let i=0;i<n;i++){
  const s0=S[i],s1=S[i+1],h=s1-s0,y0=V[i],y1=V[i+1]
  for(let s=Math.ceil(s0);s<s1&&s<=RAW;s++){
   const t=(s-s0)/h,t2=t*t,t3=t2*t
   RY[s]=(2*t3-3*t2+1)*y0+(t3-2*t2+t)*h*m[i]+(-2*t3+3*t2)*y1+(t3-t2)*h*m[i+1]
  }
 }
 RY[RAW]=RY[0]
}
// Resample to a lap length that is a whole number of 128 m scenery chunks (a <0.3% stretch), so
// chunk k and chunk k+LOOP/128 are the same piece of road and streaming wraps without a seam.
export const LOOP=Math.round(RAW/128)*128
const N=LOOP
const PX=new Float64Array(N+1),PZ=new Float64Array(N+1),PH=new Float64Array(N+1),PK=new Float32Array(N+1),PY=new Float32Array(N+1)
{
 const r=RAW/LOOP
 for(let i=0;i<=N;i++){
  const t=i*r,a=Math.min(RAW-1,Math.floor(t)),f=t-a
  PX[i]=RX[a]+(RX[a+1]-RX[a])*f;PZ[i]=RZ[a]+(RZ[a+1]-RZ[a])*f;PH[i]=RH[a]+(RH[a+1]-RH[a])*f
  PK[i]=(RK[a]+(RK[a+1]-RK[a])*f)*r;PY[i]=RY[a]+(RY[a+1]-RY[a])*f
 }
 for(let i=0;i<START.length;i++)START[i]/=r
}

const wrap=s=>{s%=LOOP;return s<0?s+LOOP:s}
export function pieceAt(s){
 s=wrap(s)
 let lo=0,hi=pieces.length-1
 while(lo<hi){const mid=(lo+hi+1)>>1;if(START[mid]<=s)lo=mid;else hi=mid-1}
 return lo
}
const TAPER=95
// Effective open lane range, tapering smoothly across a piece boundary.
export function lanes(s){
 s=wrap(s)
 const i=pieceAt(s),p=pieces[i],from=s-START[i],to=START[i+1]-s
 let lo=p[3],hi=p[4]
 if(from<TAPER){const q=pieces[(i-1+pieces.length)%pieces.length],t=smooth(.5+from/(2*TAPER));lo=q[3]+(lo-q[3])*t;hi=q[4]+(hi-q[4])*t}
 else if(to<TAPER){const q=pieces[(i+1)%pieces.length],t=smooth(.5+to/(2*TAPER));lo=q[3]+(lo-q[3])*t;hi=q[4]+(hi-q[4])*t}
 return {lo,hi}
}
// Lateral edges: where the white/yellow edge lines sit, where the car's centre must stay, and
// where the barrier stands.
export function edges(s){
 const {lo,hi}=lanes(s)
 return {lo,hi,left:(lo-.5)*LANE,right:(hi+.5)*LANE}
}
// A lane slot is usable at s when it stays open for the next `ahead` metres.
export function laneOpen(k,s,ahead=0){
 for(let d=0;d<=ahead;d+=25){const {lo,hi}=lanes(s+d);if(k<Math.ceil(lo-.02)||k>Math.floor(hi+.02))return false}
 return true
}
export function zone(s){
 const i=pieceAt(s),p=pieces[i]
 return {...ZONES[p[0]],key:p[0],index:i,flags:p[6],start:START[i],end:START[i+1]}
}
export const pieceList=()=>pieces.map((p,i)=>({key:p[0],len:p[1],turn:p[2],lo:p[3],hi:p[4],y:p[5],flags:p[6],start:START[i],end:START[i+1]}))
export const flagAt=(s,f)=>pieces[pieceAt(s)][6].includes(f)
export const covered=s=>{const p=pieces[pieceAt(s)];return p[6].includes('T')}
export const isCity=s=>ZONES[pieces[pieceAt(s)][0]].urban
// Distance into the lap where each named start lies.
export const STARTS={city:START[0]+60,alpine:START[pieces.findIndex(p=>p[0]==='pass')]+40,highway:START[pieces.findIndex(p=>p[0]==='interstate')]+40}

export function frame(s){
 const w=wrap(s),i=Math.min(N-1,Math.floor(w)),t=w-i
 const x=PX[i]+(PX[i+1]-PX[i])*t,z=PZ[i]+(PZ[i+1]-PZ[i])*t,h=PH[i]+(PH[i+1]-PH[i])*t
 const y=PY[i]+(PY[i+1]-PY[i])*t,dy=PY[i+1]-PY[i]
 const cos=Math.cos(h),sin=Math.sin(h)
 return {x,y,z,cos,sin,yaw:-h,heading:h,slope:Math.atan(dy),bend:PK[i]+(PK[i+1]-PK[i])*t}
}
export const X=s=>frame(s).x
export const Y=s=>frame(s).y
// Raw table access for the terrain builder and the minimap.
export const table={x:PX,z:PZ,y:PY,h:PH,k:PK,n:N}
