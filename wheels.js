// Redline Nine - procedural aftermarket wheel, tyre and brake library.
//
// Everything here is generated in code (no downloads): lathe-profiled barrels
// and lips, swept spokes with real cross sections (crowned, V-ridged,
// channelled, fluted, bladed), extruded window discs, three-piece bolt rings,
// lug nuts / centre-lock nuts, a lathe tyre with real circumferential grooves,
// a procedural tread normal map and raised sidewall lettering, and a brake kit
// (drilled / slotted / carbon-ceramic rotors with floating hats, painted
// calipers with a fictional logo plate).
//
// Conventions: axle along X, wheel centre at the origin, outer face toward
// side*+X. The rim and tyre (and rotor) spin about X; the caliper is its own
// object so the caller can keep it static. Geometry and materials are cached
// and shared between wheels: do not dispose them per wheel, call
// disposeWheelCache() when the garage/world is torn down.
import * as T from './lib/three.module.min.js'
import {mergeGeometries,mergeVertices} from './lib/BufferGeometryUtils.js'

const TAU=Math.PI*2,PI=Math.PI,{sin,cos,abs,max,min,hypot,pow,round,floor,ceil}=Math
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t
const sst=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const F_AX=.0125,F_H=.0185   // flange: axial thickness beyond the bead seat, height above it

// ---------------------------------------------------------------- catalogue
export const WHEEL_FAMILIES=['Five-spoke','Multi-spoke','Mesh','Deep-dish','Three-piece','Forged racing','Carbon fiber','Luxury','Track','Chrome','Exclusive']

export const WHEEL_FINISHES={
 'gloss-black':{name:'Gloss Black',color:0x07080a,metalness:0,roughness:.3,clearcoat:1,clearcoatRoughness:.03},
 'satin-black':{name:'Satin Black',color:0x101113,metalness:.2,roughness:.5,clearcoat:.4,clearcoatRoughness:.38},
 'matte-black':{name:'Matte Black',color:0x151617,metalness:0,roughness:.86},
 'gunmetal':{name:'Gunmetal',color:0x50565f,metalness:.62,roughness:.36,clearcoat:1,clearcoatRoughness:.05},
 'matte-gunmetal':{name:'Matte Gunmetal',color:0x4a4e55,metalness:.5,roughness:.66},
 'silver':{name:'Sparkle Silver',color:0xc9cdd3,metalness:.7,roughness:.33,clearcoat:1,clearcoatRoughness:.04},
 'hyper-silver':{name:'Hyper Silver',color:0xa2a7af,metalness:.8,roughness:.24,clearcoat:1,clearcoatRoughness:.03},
 'polished':{name:'Polished Aluminium',color:0xe9ebee,metalness:1,roughness:.075},
 'brushed':{name:'Brushed Aluminium',color:0xd0d3d7,metalness:1,roughness:.3,brushed:true,anisotropy:.75},
 'chrome':{name:'Chrome',color:0xf7f8fa,metalness:1,roughness:.03},
 'black-chrome':{name:'Black Chrome',color:0x34373c,metalness:1,roughness:.055},
 'bronze':{name:'Satin Bronze',color:0xa27a44,metalness:.7,roughness:.38,clearcoat:.6,clearcoatRoughness:.22},
 'gold':{name:'Gold',color:0xe8b54e,metalness:1,roughness:.2,clearcoat:1,clearcoatRoughness:.04},
 'rose-gold':{name:'Rose Gold',color:0xe7a58f,metalness:1,roughness:.2,clearcoat:1,clearcoatRoughness:.04},
 'white':{name:'Gloss White',color:0xf0f0ee,metalness:0,roughness:.28,clearcoat:1,clearcoatRoughness:.03},
 'matte-white':{name:'Matte White',color:0xe4e4e1,metalness:0,roughness:.78},
 'candy-red':{name:'Candy Red',color:0xa00d18,metalness:.75,roughness:.22,clearcoat:1,clearcoatRoughness:.02},
 'carbon':{name:'Carbon Fibre',carbon:true,metalness:.15,roughness:.36,clearcoat:1,clearcoatRoughness:.025},
 'machined':{name:'Diamond Cut',color:0xe2e5e8,metalness:1,roughness:.14,brushed:true,anisotropy:.55},
 'titanium':{name:'Titanium',color:0x8f8a85,metalness:1,roughness:.28},
 'neo-chrome':{name:'Neo Chrome',color:0xc8ccd4,metalness:1,roughness:.06,iridescence:1,iridescenceIOR:2.1,iridescenceThicknessRange:[180,760]},
 'mastery-bronze':{name:'Mastery Bronze',color:0x8a5527,metalness:.9,roughness:.2,clearcoat:1,clearcoatRoughness:.025,brushed:true,anisotropy:.45,mastery:true},
 'custom':{name:'Custom Gloss',useColor:true,metalness:.35,roughness:.26,clearcoat:1,clearcoatRoughness:.03},
 'custom-satin':{name:'Custom Satin',useColor:true,metalness:.3,roughness:.48,clearcoat:.4,clearcoatRoughness:.35},
 'custom-matte':{name:'Custom Matte',useColor:true,metalness:0,roughness:.78},
 'custom-candy':{name:'Custom Candy',useColor:true,metalness:1,roughness:.14,clearcoat:1,clearcoatRoughness:.02}
}

// Spoke spec keys (metres at 18in, widths scale with rim size):
//  n count, ph phase, w0/w1 width hub/rim, t0/t1 thickness, cr crown type, ch crown height, c chamfer,
//  sw sweep (rad at the rim), swp sweep exponent, cross (adds the mirrored family -> lattice),
//  split [gap hub, gap rim] twin spokes, y {at,sp,w} Y-split, acc diamond-cut top, r0f/r1f radial range fraction.
// Design keys: lip 'std'|'dish'|'step', dish depth (m @9.5in), cc concavity, three (bolted three-piece),
//  hub {st:'boss'|'pocket'|'cl'|'bigcap', lugs, r}, s spokes[], disc {...}, rings[], hw hardware finish, barrel finish.
const D=[
 // Five-spoke
 ['apex-5','Apex 5','Five-spoke','standard',4500,1,'silver',0,'Clean tapered five-spoke, the timeless street classic.',
  {cc:.35,hub:{st:'pocket'},s:[{n:5,w0:.048,w1:.066,cr:'round',ch:.0035,c:.0035}]}],
 ['stellar-5','Stellar','Five-spoke','standard',5200,3,'hyper-silver',0,'Wide star spokes with a crisp centre ridge.',
  {cc:.15,hub:{st:'pocket'},s:[{n:5,w0:.042,w1:.112,cr:'v',ch:.007,c:.004,fl:[.004,.004]}]}],
 ['torque-5','Torque','Five-spoke','standard',6200,5,'gunmetal',0,'Muscular five-spoke with machined centre channels.',
  {cc:.5,hub:{st:'pocket'},s:[{n:5,w0:.05,w1:.07,cr:'groove',ch:.007,c:.004}]}],
 ['vortex-5','Vortex','Five-spoke','premium',9500,12,'satin-black',0,'Swept directional five-spoke with a deep concave face.',
  {cc:.95,hub:{st:'boss'},dir:1,s:[{n:5,w0:.034,w1:.07,cr:'tilt',ch:.007,sw:.48,swp:1.7,c:.003}]}],
 ['gemini-5','Gemini','Five-spoke','premium',10800,16,'gloss-black',0,'Split five-spoke with diamond-cut faces.',
  {cc:.6,hub:{st:'pocket'},s:[{n:5,split:[.012,.04],w0:.02,w1:.022,cr:'round',ch:.0025,acc:1}]}],
 ['hydra-y5','Hydra Y','Five-spoke','premium',12400,22,'gunmetal',0,'Five forked Y-spokes for a lightweight, technical look.',
  {cc:.55,hub:{st:'boss'},s:[{n:5,y:{at:.4,sp:.5,w:.022},w0:.04,w1:.044,cr:'round',ch:.004}]}],
 // Multi-spoke
 ['radiant-10','Radiant 10','Multi-spoke','standard',4800,2,'silver',0,'Ten slender spokes, light and classic.',
  {cc:.25,hub:{st:'boss'},s:[{n:10,w0:.021,w1:.024,cr:'round',ch:.003}]}],
 ['spectre-7','Spectre 7','Multi-spoke','standard',5600,4,'gloss-black',0,'Seven ridged spokes with a sharp profile.',
  {cc:.4,hub:{st:'boss'},s:[{n:7,w0:.032,w1:.038,cr:'v',ch:.006}]}],
 ['nova-6','Nova 6','Multi-spoke','standard',6900,6,'matte-black',0,'Chunky six-lug six-spoke with flat bevelled faces.',
  {cc:.1,hub:{st:'pocket',lugs:6},s:[{n:6,w0:.05,w1:.062,t0:.04,t1:.03,cr:'bevel',ch:.006,c:.006}]}],
 ['helix-15','Helix 15','Multi-spoke','premium',11500,14,'hyper-silver',0,'Fifteen curved directional spokes.',
  {cc:.5,hub:{st:'boss'},dir:1,s:[{n:15,w0:.013,w1:.019,cr:'round',ch:.003,sw:.6,swp:1.25}]}],
 ['prism-20','Prism 20','Multi-spoke','premium',13200,19,'gloss-black',0,'Twenty paired spokes, two-tone diamond cut.',
  {cc:.45,hub:{st:'boss'},s:[{n:10,split:[.02,.021],w0:.013,w1:.015,cr:'flat',acc:1,c:.002}]}],
 ['vector-14','Vector 14','Multi-spoke','premium',12500,20,'satin-black',0,'Seven V-pairs that meet at the lip.',
  {cc:.7,hub:{st:'boss'},s:[{n:7,split:[.05,.004],w0:.017,w1:.016,cr:'round',ch:.003}]}],
 // Mesh
 ['lattice-x','Lattice','Mesh','premium',9000,9,'silver','polished','Classic cross-spoke lattice with a polished dish.',
  {lip:'dish',dish:.03,cc:.15,hub:{st:'boss'},s:[{n:10,cross:1,sw:PI/5,swp:1,w0:.012,w1:.013,t0:.028,t1:.022,cr:'round',ch:.004}]}],
 ['honeycomb','Honeycomb','Mesh','premium',11000,17,'gunmetal',0,'Solid face pierced by hexagonal cells.',
  {cc:.12,hub:{st:'boss'},disc:{t:.024,holes:'hex'}}],
 ['weave-20','Weave 20','Mesh','premium',13800,24,'gold','polished','Ten Y-spokes woven into a mesh, gold with a polished lip.',
  {lip:'dish',dish:.032,cc:.3,hub:{st:'boss'},hw:'gold',s:[{n:10,y:{at:.36,sp:.93,w:.0135},w0:.026,w1:.03,cr:'round',ch:.004}]}],
 ['gridline','Gridline','Mesh','forged',19000,38,'gunmetal','polished','Inner lattice, tie ring and twenty fine outer spokes.',
  {lip:'step',dish:.036,cc:.2,hub:{st:'boss'},rings:[{f:.5,w:.013}],
   s:[{n:10,cross:1,sw:PI/5,swp:1,r1f:.52,w0:.012,w1:.012,cr:'round',ch:.003},{n:20,ph:PI/20,r0f:.47,w0:.0095,w1:.011,cr:'round',ch:.003}]}],
 ['web-12','Web 12','Mesh','standard',7200,7,'silver',0,'Twelve spokes tied by a concentric web ring.',
  {cc:.2,hub:{st:'boss'},rings:[{f:.6,w:.014}],s:[{n:12,w0:.017,w1:.018,cr:'round',ch:.003}]}],
 // Deep-dish
 ['oldschool-8','Old School 8','Deep-dish','deep',10000,8,'gloss-black','polished','Flat eight-spoke face behind a deep polished dish.',
  {lip:'dish',dish:.058,cc:0,hub:{st:'boss'},s:[{n:8,w0:.036,w1:.05,t0:.024,t1:.02,cr:'flat',c:.004}]}],
 ['stepdish-5','Step Dish 5','Deep-dish','deep',12000,15,'white','polished','Five-spoke with a stepped deep lip.',
  {lip:'step',dish:.06,cc:.1,hub:{st:'pocket'},s:[{n:5,w0:.04,w1:.058,cr:'round',ch:.004}]}],
 ['dish-mesh','Dish Mesh','Deep-dish','deep',13600,23,'silver','polished','Fine fifteen-cross mesh set deep in a stepped lip.',
  {lip:'step',dish:.052,cc:.05,hub:{st:'boss'},s:[{n:15,cross:1,sw:TAU/15,swp:1,w0:.009,w1:.0095,t0:.024,t1:.02,cr:'round',ch:.003}]}],
 ['ronin-6','Ronin','Deep-dish','deep',15200,30,'bronze','polished','Twin six-spoke in bronze with a huge flat dish.',
  {lip:'dish',dish:.07,cc:0,hub:{st:'boss'},s:[{n:6,split:[.03,.032],w0:.017,w1:.02,cr:'flat',c:.003}]}],
 ['kaiser','Kaiser','Deep-dish','deep',16000,36,'gunmetal','chrome','Needle ten-spoke with an extreme stepped chrome lip.',
  {lip:'step',dish:.088,cc:0,hub:{st:'boss'},s:[{n:10,w0:.015,w1:.021,cr:'round',ch:.003}]}],
 // Three-piece
 ['monaco-3p','Monaco 3P','Three-piece','three-piece',22000,25,'silver','polished','Bolted three-piece with a ridged eight-cross mesh.',
  {lip:'step',dish:.045,three:1,cc:.15,hub:{st:'boss'},s:[{n:8,cross:1,sw:PI/4,swp:1,w0:.016,w1:.016,t0:.028,t1:.022,cr:'v',ch:.005}]}],
 ['regent-3p','Regent','Three-piece','three-piece',24500,32,'gloss-black','polished','Seven split spokes on a bolted step lip.',
  {lip:'step',dish:.042,three:1,cc:.3,hub:{st:'boss'},s:[{n:7,split:[.02,.03],w0:.016,w1:.018,cr:'round',ch:.003}]}],
 ['sovereign-3p','Sovereign','Three-piece','three-piece',27500,38,'gunmetal','chrome','Concave split five on a chrome three-piece lip.',
  {lip:'step',dish:.03,three:1,cc:.85,hub:{st:'pocket'},s:[{n:5,split:[.012,.042],w0:.024,w1:.026,cr:'round',ch:.0035}]}],
 ['meister-3p','Meister','Three-piece','three-piece',31000,44,'white','polished','Star six-spoke face, enormous stepped lip.',
  {lip:'step',dish:.08,three:1,cc:0,hub:{st:'boss',lugs:6},s:[{n:6,w0:.04,w1:.085,cr:'v',ch:.006,c:.004,fl:[.004,.004]}]}],
 ['concours-3p','Concours','Three-piece','three-piece',34500,50,'hyper-silver','polished','Twenty fine directional spokes, bolted three-piece.',
  {lip:'step',dish:.036,three:1,cc:.4,hub:{st:'boss'},dir:1,s:[{n:20,w0:.0095,w1:.012,cr:'round',ch:.0025,sw:.42,swp:1.2}]}],
 // Forged racing
 ['fr-10','FR-10','Forged racing','forged',16000,20,'satin-black',0,'Ten tall forged spokes with a centre-lock hub.',
  {cc:.6,hub:{st:'cl'},s:[{n:10,w0:.019,w1:.021,t0:.046,t1:.03,cr:'v',ch:.005}]}],
 ['fr-y6','FR-Y6','Forged racing','forged',19500,28,'gunmetal',0,'Six machined Y-spokes, forged monoblock.',
  {cc:.7,hub:{st:'boss',lugs:6},s:[{n:6,y:{at:.5,sp:.42,w:.02},w0:.042,w1:.044,cr:'groove',ch:.006}]}],
 ['sabre-6','Sabre','Forged racing','forged',17500,26,'bronze',0,'Slim deep-concave six-spoke, forged bronze.',
  {cc:1.05,hub:{st:'pocket',lugs:6},s:[{n:6,w0:.028,w1:.046,cr:'groove',ch:.005,c:.003}]}],
 ['blade-7','Blade','Forged racing','forged',22500,42,'matte-gunmetal',0,'Seven sharp directional blades, forged and deep.',
  {cc:.85,hub:{st:'boss'},dir:1,s:[{n:7,w0:.026,w1:.06,cr:'tilt',ch:.01,sw:.62,swp:1.5}]}],
 ['monoblock-m7','Monoblock M7','Forged racing','forged',25000,46,'hyper-silver',0,'Seven forged twin spokes, maximum concave.',
  {cc:1.2,hub:{st:'boss'},s:[{n:7,split:[.007,.034],w0:.018,w1:.02,cr:'round',ch:.003}]}],
 // Carbon fiber
 ['graphite-5','Graphite 5','Carbon fiber','carbon',42000,55,'carbon','carbon','One-piece carbon five-spoke with a carbon barrel.',
  {cc:.5,hub:{st:'boss'},barrel:'carbon',hw:'titanium',s:[{n:5,w0:.048,w1:.06,t0:.04,t1:.03,cr:'round',ch:.006}]}],
 ['graphite-y','Graphite Y','Carbon fiber','carbon',47500,60,'carbon','carbon','Carbon Y-spokes with titanium hardware.',
  {cc:.6,hub:{st:'boss'},barrel:'carbon',hw:'titanium',s:[{n:5,y:{at:.45,sp:.55,w:.024},w0:.046,w1:.05,cr:'round',ch:.005}]}],
 ['graphite-10','Graphite 10','Carbon fiber','carbon',53000,65,'carbon','carbon','Ten swept carbon spokes, centre-lock.',
  {cc:.7,hub:{st:'cl'},dir:1,barrel:'carbon',hw:'titanium',s:[{n:10,w0:.02,w1:.03,cr:'tilt',ch:.005,sw:.5,swp:1.4}]}],
 ['graphite-aero','Graphite Aero','Carbon fiber','carbon',59000,70,'carbon','carbon','Carbon aero cover with turbine vents.',
  {cc:-.25,hub:{st:'cl'},dir:1,barrel:'carbon',hw:'titanium',aero:{inner:.62,fins:16}}],
 // Luxury
 ['regalia-10','Regalia','Luxury','premium',13500,18,'hyper-silver',0,'Ten bevelled spokes with two-tone diamond-cut faces.',
  {cc:.2,hub:{st:'boss'},s:[{n:10,w0:.024,w1:.032,cr:'bevel',ch:.004,c:.003,acc:1}]}],
 ['ambassador','Ambassador','Luxury','forged',21000,40,'polished',0,'Polished pepper-pot disc with a grand centre cap.',
  {cc:.1,hub:{st:'bigcap'},disc:{t:.022,holes:'pepper'}}],
 ['chancellor','Chancellor','Luxury','premium',13000,21,'chrome',0,'Seven parallel twin spokes in mirror chrome.',
  {cc:.35,hub:{st:'boss'},s:[{n:7,split:[.024,.026],w0:.016,w1:.018,cr:'round',ch:.004}]}],
 ['pinnacle-14','Pinnacle','Luxury','forged',23500,44,'silver',0,'Fourteen counter-twisted spokes, diamond cut.',
  {cc:.35,hub:{st:'boss'},s:[{n:7,w0:.014,w1:.019,cr:'round',ch:.003,sw:.3,swp:1.3,acc:1},{n:7,ph:PI/7,w0:.014,w1:.019,cr:'round',ch:.003,sw:-.3,swp:1.3,acc:1}]}],
 ['monarch-18','Monarch','Luxury','three-piece',29000,48,'polished','polished','Eighteen fluted spokes, hidden-bolt three-piece.',
  {lip:'step',dish:.03,three:1,cc:.15,hub:{st:'bigcap'},s:[{n:18,w0:.016,w1:.021,cr:'concave',ch:.0035,c:.002}]}],
 // Track
 ['circuit-cl6','Circuit CL','Track','forged',18000,27,'matte-black',0,'Six bevelled spokes on a centre-lock race hub.',
  {cc:.3,hub:{st:'cl'},s:[{n:6,w0:.04,w1:.05,cr:'bevel',ch:.006,c:.004}]}],
 ['gt-ten','GT Ten','Track','forged',21000,35,'white',0,'Five parallel twin spokes on a centre-lock race hub.',
  {cc:.4,hub:{st:'cl'},s:[{n:5,split:[.03,.032],w0:.018,w1:.019,t0:.04,t1:.026,cr:'flat',c:.0025}]}],
 ['turbofan','Turbofan','Track','premium',13800,31,'white',0,'Classic turbofan blades with an outer ring.',
  {cc:.05,hub:{st:'cl'},dir:1,rings:[{f:.86,w:.03,acc:0}],s:[{n:24,r1f:.9,w0:.012,w1:.02,t0:.016,t1:.012,cr:'tilt',ch:.006,sw:.32,swp:1.2,c:.0015}]}],
 ['aero-disc','Aero Disc','Track','forged',24500,52,'silver',0,'Smooth endurance aero disc with cooling slots.',
  {cc:-.3,hub:{st:'cl'},aero:{slots:1}}],
 ['endurance-5','Endurance','Track','forged',20000,40,'gunmetal',0,'Wide ribbed five-spoke, centre-lock.',
  {cc:.6,hub:{st:'cl'},s:[{n:5,w0:.05,w1:.066,cr:'rib',ch:.006,c:.004}]}],
 // Chrome
 ['chrome-star','Star Thrust','Chrome','standard',7400,10,'chrome',0,'Vintage tapered five-spoke tied into a solid outer ring.',
  {cc:.1,hub:{st:'pocket'},hw:'chrome',rings:[{f:.9,w:.05,up:.0045}],s:[{n:5,r1f:.93,w0:.026,w1:.085,cr:'round',ch:.006,c:.004,fl:[.006,0]}]}],
 ['bigbody-6','Big Body 6','Chrome','premium',9800,11,'chrome',0,'Rounded six-spoke with a big dome cap.',
  {cc:.25,hub:{st:'bigcap',lugs:6},s:[{n:6,w0:.04,w1:.05,t0:.04,cr:'round',ch:.008}]}],
 ['royal-wire','Royal Wire','Chrome','premium',12000,13,'chrome','chrome','72-spoke laced wire wheel with a knock-off spinner.',
  {lip:'dish',dish:.035,cc:0,hub:{st:'none'},wire:1}],
 ['chrome-lace','Chrome Lace','Chrome','premium',11000,16,'chrome',0,'Eight delicate Y-spokes in chrome.',
  {cc:.3,hub:{st:'boss'},s:[{n:8,y:{at:.46,sp:.5,w:.0125},w0:.022,w1:.024,cr:'round',ch:.003}]}],
 // Exclusive
 ['aurum','Aurum','Exclusive','prestige',85000,75,'gold','polished','Gold three-piece lattice with gold hardware.',
  {lip:'step',dish:.05,three:1,cc:.2,hub:{st:'boss'},hw:'gold',s:[{n:12,cross:1,sw:PI/6,swp:1,w0:.011,w1:.012,t0:.026,t1:.02,cr:'round',ch:.004,acc:1}]}],
 ['phantom','Phantom Turbine','Exclusive','prestige',110000,82,'black-chrome',0,'Deep directional turbine blades in black chrome.',
  {cc:.9,hub:{st:'cl'},dir:1,hw:'neo-chrome',rings:[{f:.9,w:.026,acc:1}],s:[{n:14,r1f:.93,w0:.014,w1:.032,t0:.03,t1:.02,cr:'tilt',ch:.006,sw:.75,swp:1.35}]}],
 ['halo','Halo','Exclusive','prestige',95000,78,'rose-gold',0,'Rose-gold split spokes floating on a halo ring.',
  {cc:.7,hub:{st:'boss'},rings:[{f:.7,w:.013,acc:1}],s:[{n:6,split:[.014,.03],w0:.018,w1:.019,cr:'round',ch:.003}]}],
 ['zenith','Zenith','Exclusive','prestige',150000,90,'carbon','neo-chrome','Carbon Y-mesh face on a neo-chrome bolted lip.',
  {lip:'step',dish:.04,three:1,cc:.4,hub:{st:'cl'},hw:'titanium',barrel:'carbon',s:[{n:10,y:{at:.42,sp:.9,w:.014},w0:.026,w1:.03,cr:'round',ch:.004}]}],
 ['eclipse','Eclipse','Exclusive','prestige',75000,70,'black-chrome',0,'Twenty deep-concave spokes in black chrome.',
  {cc:1.1,hub:{st:'boss'},hw:'black-chrome',s:[{n:20,w0:.0095,w1:.014,cr:'v',ch:.003}]}]
]
const DESIGN={}
export const WHEELS=D.map(([id,name,family,tier,price,level,defaultFinish,lip,desc,g])=>{
 DESIGN[id]={id,name,family,tier,price,level,defaultFinish,defaultLip:lip||defaultFinish,desc,g}
 return {id,name,family,tier,price,level,defaultFinish,defaultLip:lip||defaultFinish,directional:!!g.dir,centreLock:g.hub?.st==='cl',desc}
})

// ---------------------------------------------------------------- caches
const GEO=new Map(),MAT=new Map(),TEX=new Map()
const memo=(m,k,f)=>{let v=m.get(k);if(v===undefined){v=f();m.set(k,v)}return v}
export function disposeWheelCache(){
 const seen=new Set()
 const kill=o=>{if(!o||seen.has(o))return;seen.add(o);if(o.isBufferGeometry||o.isMaterial||o.isTexture)o.dispose();else if(typeof o==='object')for(const k in o)kill(o[k])}
 for(const m of [GEO,MAT,TEX]){for(const v of m.values())kill(v);m.clear()}
}

// ---------------------------------------------------------------- mesh building
class Mesher{
 constructor(){this.p=[];this.n=[];this.t=[];this.i=[]}
 get count(){return this.p.length/3}
 v(x,y,z,nx,ny,nz,u,w){this.p.push(x,y,z);this.n.push(nx,ny,nz);this.t.push(u,w);return this.p.length/3-1}
 geo(normals){
  if(!this.i.length)return null
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(this.t,2))
  g.setIndex(this.i);if(normals)g.computeVertexNormals();return g
 }
}
// Flip triangle winding when the largest triangle disagrees with the intended normal.
function orient(P,N,idx,want){
 let best=0,dot=0
 for(let t=0;t<idx.length&&t<3000;t+=3){
  const a=idx[t]*3,b=idx[t+1]*3,c=idx[t+2]*3
  const ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2]
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,ar=nx*nx+ny*ny+nz*nz
  if(ar>best){best=ar;const w=want?want(a):[N[a]+N[b]+N[c],N[a+1]+N[b+1]+N[c+1],N[a+2]+N[b+2]+N[c+2]];dot=nx*w[0]+ny*w[1]+nz*w[2]}
 }
 if(dot<0)for(let t=0;t<idx.length;t+=3){const k=idx[t+1];idx[t+1]=idx[t+2];idx[t+2]=k}
 return idx
}
// Round the corners of a polyline [[x,r,radius]] -> [{x,r,h}] (h = hard normal break).
function fillet(pts,k){
 const out=[]
 for(let i=0;i<pts.length;i++){
  const [x,r,rad,kk]=pts[i],q=kk==null?k:min(k,kk)
  if(i===0||i===pts.length-1||!rad||q<1){out.push({x,r,h:i>0&&i<pts.length-1&&(!rad||q<1)});continue}
  const [ax,ar]=pts[i-1],[bx,br]=pts[i+1],la=hypot(ax-x,ar-r),lb=hypot(bx-x,br-r)
  const d=min(rad,la*.48,lb*.48),p0=[x+(ax-x)/la*d,r+(ar-r)/la*d],p2=[x+(bx-x)/lb*d,r+(br-r)/lb*d]
  for(let j=0;j<=q;j++){const t=j/q,a=(1-t)*(1-t),b=2*t*(1-t),c=t*t;out.push({x:a*p0[0]+b*x+c*p2[0],r:a*p0[1]+b*r+c*p2[1],h:false})}
 }
 return out
}
// Surface of revolution about X. Profile in (x, r); the visible side is on the right of travel
// ((dr,-dx) normal). u runs clockwise seen from +X. Returns triangle offsets per profile point.
function lathe(m,prof,o={}){
 const segs=o.segs||48,span=o.span??TAU,a0=o.a0??0,uLen=o.uLen??1,n=prof.length,sn=[],acc=[0]
 for(let i=0;i<n-1;i++){const dx=prof[i+1].x-prof[i].x,dr=prof[i+1].r-prof[i].r,L=hypot(dx,dr)||1e-9;sn.push([dr/L,-dx/L]);acc.push(acc[i]+L)}
 const rows=[]
 for(let i=0;i<n;i++){
  const p=prof[i],v=o.v?o.v(p,i,acc):acc[i]
  if(i===0)rows.push({p,n:sn[0],v,j:0,i})
  else if(i===n-1)rows.push({p,n:sn[n-2],v,j:1,i})
  else if(p.h){rows.push({p,n:sn[i-1],v,j:1,i});rows.push({p,n:sn[i],v,j:0,i})}
  else{const a=sn[i-1],b=sn[i],x=a[0]+b[0],y=a[1]+b[1],L=hypot(x,y)||1;rows.push({p,n:[x/L,y/L],v,j:1,i})}
 }
 const base=m.count,W=segs+1
 for(const row of rows)for(let j=0;j<=segs;j++){
  const a=a0-span*j/segs,c=cos(a),s=sin(a),{x,r}=row.p
  let u=j/segs*uLen,v=row.v
  if(o.planar){u=.5-r*s/(2*o.planar);v=.5+r*c/(2*o.planar)}
  m.v(x,r*c,r*s,row.n[0],row.n[1]*c,row.n[1]*s,u,v)
 }
 const idx=[],mark=[]
 for(let k=1;k<rows.length;k++){
  if(!rows[k].j)continue
  mark.push([rows[k].i,idx.length])
  const A=base+(k-1)*W,B=base+k*W
  for(let j=0;j<segs;j++)idx.push(A+j,B+j,B+j+1,A+j,B+j+1,A+j+1)
 }
 orient(m.p,m.n,idx)
 for(const q of idx)m.i.push(q)
 return mark
}
// Proper creased normals (BufferGeometryUtils.toCreasedNormals hashes at 1cm, too coarse for bolts).
function creased(geo,angle=.6){
 const g=geo.index?geo.toNonIndexed():geo,P=g.attributes.position,n=P.count,cd=cos(angle)
 const fn=new Float32Array(n),map=new Map(),key=i=>round(P.getX(i)*1e5)+','+round(P.getY(i)*1e5)+','+round(P.getZ(i)*1e5)
 const F=[],a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 for(let i=0;i<n;i+=3){
  a.fromBufferAttribute(P,i);b.fromBufferAttribute(P,i+1);c.fromBufferAttribute(P,i+2)
  const nn=new T.Vector3().crossVectors(c.sub(b),a.sub(b))
  const ar=nn.length();nn.normalize();F.push(nn)
  for(let k=0;k<3;k++){const h=key(i+k);let l=map.get(h);if(!l)map.set(h,l=[]);l.push([nn,ar])}
 }
 const out=new Float32Array(n*3),s=new T.Vector3()
 for(let i=0;i<n;i++){
  const f=F[floor(i/3)];s.set(0,0,0)
  for(const [nn,ar] of map.get(key(i)))if(nn.dot(f)>cd)s.addScaledVector(nn,ar+1e-12)
  if(s.lengthSq()<1e-20)s.copy(f);s.normalize();out[i*3]=s.x;out[i*3+1]=s.y;out[i*3+2]=s.z
 }
 g.setAttribute('normal',new T.BufferAttribute(out,3))
 const r=mergeVertices(g,1e-5);if(g!==geo)g.dispose();return r
}
function mirrorX(geo,flipU){
 const g=geo.clone(),P=g.attributes.position,N=g.attributes.normal,U=g.attributes.uv
 for(let i=0;i<P.count;i++){P.setX(i,-P.getX(i));N.setX(i,-N.getX(i));if(flipU&&U)U.setX(i,1-U.getX(i))}
 const I=g.index.array;for(let t=0;t<I.length;t+=3){const k=I[t+1];I[t+1]=I[t+2];I[t+2]=k}
 g.computeBoundingSphere();return g
}
// Map a 2D shape (sx = viewer right = -Z, sy = up = +Y) extruded along e onto wheel coordinates.
function shapeToWheel(g,xOf){
 const P=g.attributes.position
 for(let i=0;i<P.count;i++){const sx=P.getX(i),sy=P.getY(i),e=P.getZ(i);P.setXYZ(i,xOf(sx,sy,e),sy,-sx)}
 g.deleteAttribute('normal');return g
}
const toX=(g)=>g.rotateZ(-PI/2)   // cylinder axis Y -> X
function place(g,x,r,a,rx=0){const q=g.clone();if(rx)q.rotateX(rx);q.translate(x,r*cos(a),r*sin(a));return q}

// ---------------------------------------------------------------- spoke sweep
const CROWN={
 flat:{f:()=>0,nv:[1,1]},
 round:{f:v=>1-v*v,nv:[6,3]},
 v:{f:v=>1-abs(v),nv:[2,2],hard:[1]},
 groove:{f:v=>{const a=abs(v);return -(1-sst(.16,.46,a))},nv:[8,4]},
 concave:{f:v=>-(1-v*v),nv:[6,3]},
 tilt:{f:v=>v,nv:[1,1]},
 bevel:{f:v=>min(1,(1-abs(v))*2.5),nv:[5,5],hard:[1,4]},
 rib:{f:v=>1-sst(.18,.4,abs(v)),nv:[8,4]}
}
// S: {nu,nv,r(u),a(u),lat(u),hw(u),t(u),cr(vn),hardK,c,draft,prof(r),xo,cap0,cap1}
function sweep(S){
 const nu=S.nu,nv=S.nv,top=new Mesher(),side=new Mesher()
 const C=u=>{const r=S.r(u),a=S.a(u),l=S.lat?S.lat(u):0;return [r*cos(a)-l*sin(a),r*sin(a)+l*cos(a)]}
 const rows=[];let s=0,prev=null
 for(let i=0;i<=nu;i++){
  const u=i/nu,c=C(u),e=.002,c1=C(min(1,u+e)),c0=C(max(0,u-e))
  if(prev)s+=hypot(c[0]-prev[0],c[1]-prev[1]);prev=c
  let ty=c1[0]-c0[0],tz=c1[1]-c0[1];const tl=hypot(ty,tz)||1;ty/=tl;tz/=tl
  let py=-tz,pz=ty;const a=S.a(u);if(-py*sin(a)+pz*cos(a)<0){py=-py;pz=-pz}
  const hw=S.hw(u),t=S.t(u),hb=hw*(S.draft??.8),ch=min(S.c??.003,hw*.35,t*.3),eR=S.cr(1),eL=S.cr(-1)
  const L=[[hb,-t],[hw,eR-ch]]
  for(let k=0;k<=nv;k++){const vn=1-2*k/nv;L.push([vn*(hw-ch),S.cr(vn)])}
  L.push([-hw,eL-ch],[-hb,-t])
  rows.push({s,t:[ty,tz],pts:L.map(([l,d])=>{const y=c[0]+py*l,z=c[1]+pz*l;return [S.prof(hypot(y,z))+d+(S.xo||0),y,z,l,d]})})
 }
 const np=nv+5,runs=[[0,1],[1,2]],tk=[2]
 for(const h of S.hardK||[])tk.push(2+h)
 tk.push(2+nv)
 const tops=[];for(let q=0;q<tk.length-1;q++){const r=[];for(let k=tk[q];k<=tk[q+1];k++)r.push(k);tops.push(r)}
 runs.push([2+nv,3+nv],[3+nv,4+nv],[4+nv,0])
 const build=(m,run,isTop)=>{
  const base=m.count,len=run.length
  for(const row of rows)for(const k of run){const p=row.pts[k];m.v(p[0],p[1],p[2],0,0,0,row.s,isTop||k===0||k===np-1?p[3]:p[4])}
  for(let i=0;i<nu;i++)for(let k=0;k<len-1;k++){const a=base+i*len+k,b=a+len;m.i.push(a,b,b+1,a,b+1,a+1)}
 }
 for(const r of tops)build(top,r,true)
 for(const r of runs)build(side,r,false)
 // winding: the middle of the top surface must face +X
 const ti=top.i,tp=top.p,mid=floor(ti.length/6)*3
 const A=ti[mid]*3,B=ti[mid+1]*3,Cc=ti[mid+2]*3
 const nx=(tp[B+1]-tp[A+1])*(tp[Cc+2]-tp[A+2])-(tp[B+2]-tp[A+2])*(tp[Cc+1]-tp[A+1])
 if(nx<0)for(const m of [top,side])for(let t=0;t<m.i.length;t+=3){const k=m.i[t+1];m.i[t+1]=m.i[t+2];m.i[t+2]=k}
 // end caps (for Y trunks and free ends)
 for(const [on,row,sg] of [[S.cap0,rows[0],-1],[S.cap1,rows[nu],1]]){
  if(!on)continue
  const base=side.count,cx=[0,0,0],uniq=row.pts.filter((p,k)=>k<np)
  for(const p of uniq){cx[0]+=p[0]/np;cx[1]+=p[1]/np;cx[2]+=p[2]/np}
  const c0=side.v(cx[0],cx[1],cx[2],0,0,0,0,0)
  for(const p of uniq)side.v(p[0],p[1],p[2],0,0,0,p[3],p[4])
  const idx=[];for(let k=0;k<np;k++)idx.push(c0,base+1+k,base+1+(k+1)%np)
  orient(side.p,side.n,idx,()=>[0,row.t[0]*sg,row.t[1]*sg])
  for(const q of idx)side.i.push(q)
 }
 return {top:top.geo(true),side:side.geo(true)}
}

// ---------------------------------------------------------------- rim context
const R18=.2285,CAP_R=.0335
function rimContext(d,Dm,Wm,detail){
 const g=d.g,R=Dm/2,W=Wm,k=R/R18,lip=g.lip||'std',xFace=W/2+F_AX
 const dish=lip==='std'?(g.lipD??.017):max(.024,(g.dish??.05)+(W-.24)*.7)
 const xJ=xFace-dish,rIn=R-.011,rWall=lip==='std'?rIn:R-.0095,rStep=lip==='step'?rWall-.014:rWall
 const three=!!g.three,rRing0=three?rStep-.03:0
 const cd=(g.cc??.3)*(.012+max(0,W-.17)*.45),xHub=xJ-cd
 const hub=g.hub||{},lugs=hub.lugs??5
 const rFaceEnd=three?rRing0:rWall,rB0=.068
 const prof=r=>{const s=clamp((r-rB0)/(rFaceEnd-rB0));return xHub+cd*pow(s,1.6)}
 const segs=detail>=2?64:detail===1?36:24
 const maxCrown=max(0,...(g.s||[]).map(s=>{const c=CROWN[s.cr||'round'];return (s.ch??.003)*max(c.f(0),c.f(1),c.f(.5))}))
 const ctx={d,g,R,W,k,lip,xFace,dish,xJ,rIn,rWall,rStep,three,rRing0,cd,xHub,hub,lugs,prof,segs,detail,maxCrown,
  fk:detail>=2?3:1,
  sr1:three?rRing0+.012:rWall+.007,
  buckets:{},put(b,geo){if(geo)(this.buckets[b]||(this.buckets[b]=[])).push(geo)},
  ms:{},m(b){return this.ms[b]||(this.ms[b]=new Mesher())}}
 const st=hub.st||'boss'
 ctx.rB=hub.r??(st==='cl'?.074:lugs===6?.09:.084)
 ctx.rL=lugs===6?.0605:.0575
 ctx.sr0=st==='pocket'?CAP_R+.004:st==='none'?.05:ctx.rB-.009
 ctx.xTop=xHub+maxCrown+.004       // boss face
 ctx.mountX=xHub-.03               // hub mounting face
 ctx.brakeX=xHub-.075              // rotor mid plane
 ctx.clearR=rIn-.004               // inner barrel clearance for the caliper
 const s0=(g.s||[])[0]
 ctx.strands=(g.s||[]).reduce((a,s)=>a+s.n*(s.split||s.cross?2:1)*(s.y?2.5:1),0)
 ctx.pitch=s0?TAU/s0.n:TAU/5;ctx.phase=s0?(s0.ph||0):0
 return ctx
}

function barrel(ctx){
 const {R,W,xFace,xJ,rIn,rWall,rStep,lip,segs,fk}=ctx,xs=xJ-.016,uLen=TAU*R
 const L=[[xs,rStep,0]]
 if(lip==='step'){const xSt=xFace-(xFace-xJ)*.42;L.push([xSt,rStep,.003,2],[xSt,rWall,.0025,2])}
 L.push([xFace,rWall,.0045],[xFace,R+F_H,.0068],[W/2+.0012,R+F_H,.004,1],[W/2,R+.004,0])
 lathe(ctx.m('lip'),fillet(L,fk),{segs,uLen})
 const B=[[W/2,R+.004,0],[W/2-.005,R,.003],[-W/2+.005,R,.003],[-W/2,R+.004,.003],[-W/2-.0012,R+F_H,.004],[-xFace,R+F_H,.006],[-xFace,rIn,.004]]
 if(rStep!==rIn)B.push([xs-.003,rIn,0],[xs-.003,rStep,0],[xs,rStep,0]);else B.push([xs,rIn,0])
 lathe(ctx.m('barrel'),fillet(B,ctx.detail>=2?1:0),{segs,uLen})
 if(ctx.three){
  // bolted centre ring of the three-piece + assembly bolts
  const x=xJ+.003,r0=ctx.rRing0,r1=rStep+.003
  lathe(ctx.m('face'),fillet([[x-.016,r0,0],[x,r0,.004],[x,r1-.002,0],[x-.003,r1,0]],fk),{segs,uLen})
  if(ctx.detail>0){const n=ctx.g.bolts??(ctx.R>.25?36:30);bolts(ctx,n,(r0+rStep)/2+.0015,x,ctx.g.hub?.st==='bigcap'&&ctx.d.id==='monarch-18'?.0034:.0046)}
 }
}
function bolts(ctx,n,r,x,s){
 const head=memo(GEO,'bolt'+s+'|'+ctx.detail,()=>{const c=new T.CylinderGeometry(s*.92,s,s*.9,ctx.detail>=2?8:5,1);c.setIndex(Array.from(c.index.array.slice(0,c.index.count-(ctx.detail>=2?8:5)*3)));toX(c);c.translate(s*.45,0,0);return creased(c,.5)})
 const sock=memo(GEO,'sock'+s,()=>{const c=new T.CircleGeometry(s*.45,6);c.rotateY(PI/2);c.translate(s*.9+.0002,0,0);return c})
 for(let i=0;i<n;i++){const a=(i+.5)/n*TAU;ctx.put('hw',place(head,x,r,a));if(ctx.detail>=2)ctx.put('dark',place(sock,x,r,a))}
}

// ---------------------------------------------------------------- spokes, discs, rings
function spokes(ctx,s){
 const {k}=ctx,n=s.n,pitch=TAU/n,ph=s.ph||0,crown=CROWN[s.cr||'round'],chH=s.ch??.003
 const R0=ctx.sr0,R1=ctx.sr1,r0=s.r0f!=null?lerp(R0,R1,s.r0f):R0,r1=s.r1f!=null?lerp(R0,R1,s.r1f):R1
 // density scales down with the number of spoke strands so busy designs stay inside the budget
 const strands=ctx.strands,busy=strands>=20?2:strands>=12?1:0
 const nv=ctx.detail>=2?min(crown.nv[0],[8,4,2][busy]+(crown.hard?1:0)):ctx.detail===1?min(crown.nv[1],busy?2:4):1
 const nu=ctx.detail>=2?[s.sw?14:10,s.sw?10:8,7][busy]:ctx.detail===1?(busy?4:6):3
 const fl=s.fl||[.006,.007]
 const width=(w0,w1,a=0,b=1)=>u=>{const U=lerp(a,b,u);return k*(lerp(w0,w1,U)/2+fl[0]*max(0,1-U/.18)**2*(r0>R0+.01?0:1)+fl[1]*max(0,(U-.84)/.16)**2*(r1<R1-.01?0:1))}
 const thickR=r=>lerp(s.t0??.034,s.t1??.024,clamp((r-R0)/(R1-R0)))
 const base={nv,cr:v=>crown.f(v)*chH,hardK:nv>1?crown.hard:null,c:s.c??.003,draft:s.draft??.8,prof:ctx.prof}
 const out=S=>{S.t=u=>thickR(S.r(u));const g=sweep({...base,...S});ctx.put(s.acc?'accent':'face',g.top);ctx.put('face',g.side)}
 const sw=s.sw||0,swp=s.swp??1.4
 for(let i=0;i<n;i++){
  const a0=ph+i*pitch
  if(s.split){
   for(const sg of [-1,1])out({nu,xo:sg*.0004,r:u=>lerp(r0,r1,u),a:u=>a0+sw*pow(u,swp),lat:u=>sg*k*lerp(s.split[0],s.split[1],u)/2,hw:width(s.w0,s.w1)})
  }else if(s.y){
   const uy=s.y.at,rY=lerp(r0,r1,uy),wb=s.y.w
   out({nu:max(3,round(nu*uy)+1),cap1:1,r:u=>lerp(r0,rY+.014,u),a:()=>a0,hw:width(s.w0,s.w1,0,uy+.05)})
   for(const sg of [-1,1]){
    const spread=s.y.sp*pitch/2
    out({nu:max(3,round(nu*(1-uy))+2),xo:-.0006,r:u=>lerp(rY-.01,r1,u),a:u=>a0+sg*spread*(1-(1-u)*(1-u)),lat:u=>sg*k*wb*.5*(1-u)*(1-u),
     hw:u=>k*(wb/2+fl[1]*max(0,(u-.84)/.16)**2+.004*max(0,1-u/.25)**2)})
   }
  }else{
   // cross: the two families run from -sw/2 to +sw/2 so they cross at mid radius (diamond lattice)
   if(s.cross){
    // straight chords: a(r)=a0+dir*(mid-asin(p/r)); p solved so the sweep from hub to rim equals sw
    let lo=0,hi=r0*.9999;for(let it=0;it<50;it++){const p=(lo+hi)/2;(Math.asin(p/r0)-Math.asin(p/r1)>sw)?hi=p:lo=p}
    const p=(lo+hi)/2,mid=(Math.asin(p/r0)+Math.asin(p/r1))/2
    for(const dir of [1,-1])out({nu:max(3,nu-4),xo:dir*.0005,r:u=>lerp(r0,r1,u),a:u=>a0+dir*(mid-Math.asin(p/lerp(r0,r1,u))),hw:width(s.w0,s.w1)})
   }else out({nu,r:u=>lerp(r0,r1,u),a:u=>a0+sw*pow(u,swp),hw:width(s.w0,s.w1)})
  }
 }
}
function ring(ctx,rg){
 const rc=lerp(ctx.sr0,ctx.sr1,rg.f),w=rg.w*ctx.k,r0=rc-w/2,r1=rc+w/2,t=.022,up=rg.up??(ctx.maxCrown+.0015),p=ctx.prof
 const P=[[p(r0)+up-t,r0,0],[p(r0)+up,r0,.003],[p(r1)+up,r1,.003],[p(r1)+up-t,r1,0]]
 lathe(ctx.m(rg.acc?'accent':'face'),fillet(P,min(2,ctx.fk)),{segs:ctx.segs,uLen:TAU*rc})
}
function holeShapes(ctx,kind){
 const k=ctx.k,polys=[],at=(rho,a)=>[-rho*sin(a),rho*cos(a)]
 const poly=(cx,cy,pts)=>pts.map(([x,y])=>[cx+x,cy+y])
 const circle=(rad,n)=>{const p=[];for(let i=0;i<n;i++)p.push([rad*cos(-i/n*TAU),rad*sin(-i/n*TAU)]);return p}
 const rot=(pts,a)=>pts.map(([x,y])=>[x*cos(a)-y*sin(a),x*sin(a)+y*cos(a)])
 const hs=ctx.detail>=2?12:ctx.detail===1?8:6
 if(kind==='hex'){
  // true honeycomb: hex lattice clipped to the face annulus
  const a=.0235*k,ah=a-.0034*k,lo=ctx.rB+.008,hi=ctx.sr1-.012,n=ceil(hi/a)+2
  for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++){
   const cx=Math.sqrt(3)*a*(i+j/2),cy=1.5*a*j,d=hypot(cx,cy)
   if(d-ah<lo||d+ah>hi)continue
   const h=[];for(let m=0;m<6;m++){const b=PI/2-m/6*TAU;h.push([ah*cos(b),ah*sin(b)])}
   polys.push(poly(cx,cy,h))
  }
 }else if(kind==='pepper'){
  for(const [rho,n,rad,ph] of [[.116,10,.019,0],[.176,10,.026,PI/10],[.196,10,.012,0]])for(let i=0;i<n;i++){
   const [cx,cy]=at(rho*k,ph+i*TAU/n);polys.push(poly(cx,cy,circle(rad*k,hs)))
  }
 }
 return polys
}
function disc(ctx,ds){
 const sh=new T.Shape(),rO=ctx.sr1-.002,N=ctx.detail>=2?80:40
 for(let i=0;i<N;i++){const a=i/N*TAU;i?sh.lineTo(rO*cos(a),rO*sin(a)):sh.moveTo(rO*cos(a),rO*sin(a))}
 for(const h of holeShapes(ctx,ds.holes)){const p=new T.Path();h.forEach(([x,y],i)=>i?p.lineTo(x,y):p.moveTo(x,y));p.closePath();sh.holes.push(p)}
 const t=ds.t??.024,b=.0028
 const g=new T.ExtrudeGeometry(sh,{depth:t,bevelEnabled:ctx.detail>1,bevelThickness:b,bevelSize:b,bevelSegments:1,curveSegments:1})
 shapeToWheel(g,(sx,sy,e)=>ctx.prof(hypot(sx,sy))-t+e-.0005)
 ctx.put('face',creased(g,.55));g.dispose()
}
// smooth dome cover (aero discs) with dark vents / fins
function aero(ctx,a){
 const {prof,segs,fk,k}=ctx,r1=ctx.sr1-.002,top=ctx.maxCrown,uLen=TAU*ctx.R
 if(a.slots){
  const P=[[prof(.06)+.002,.06,0]];for(let i=1;i<=8;i++){const r=lerp(.06,r1,i/8);P.push([prof(r)+.002,r,0])}
  P.push([prof(r1)-.02,r1,0])
  lathe(ctx.m('face'),P.map(([x,r])=>({x,r,h:false})),{segs:ctx.detail>=2?96:56,uLen})
  // recessed cooling slots: dark lozenges sitting on the dome
  const n=12,len=.034*k,wid=.0085*k
  for(const [rho,cnt,L,Wd,ph] of [[.178*k,n,len,wid,0],[.105*k,6,.02*k,.008*k,PI/6]])for(let i=0;i<cnt;i++){
   const ang=ph+i*TAU/cnt,sh=new T.Shape()
   const q=8;for(let j=0;j<=q;j++){const b=PI/2+j/q*PI;sh[j?'lineTo':'moveTo'](-L/2+Wd/2*cos(b),Wd/2*sin(b))}
   for(let j=0;j<=q;j++){const b=-PI/2+j/q*PI;sh.lineTo(L/2+Wd/2*cos(b),Wd/2*sin(b))}
   const g=new T.ShapeGeometry(sh);const pos=g.attributes.position
   for(let v=0;v<pos.count;v++){const tx=pos.getX(v),ty=pos.getY(v),rr=rho+tx,aa=ang+ty/rho
    pos.setXYZ(v,prof(rr)+.0026,rr*cos(aa),rr*sin(aa))}
   g.computeVertexNormals();const nrm=g.attributes.normal;let fl=0
   for(let v=0;v<nrm.count;v++)fl+=nrm.getX(v)
   if(fl<0){const I=g.index.array;for(let t=0;t<I.length;t+=3){const kk=I[t+1];I[t+1]=I[t+2];I[t+2]=kk};g.computeVertexNormals()}
   ctx.put('dark',g)
  }
  // painted accent stripe
  lathe(ctx.m('accent'),[[.15*k,0],[.158*k,0]].map(([r])=>({x:prof(r)+.0027,r,h:false})),{segs,uLen})
 }else{
  // carbon turbine: solid inner dome + swept fins over the outer annulus
  const ri=lerp(ctx.sr0,r1,a.inner)
  const P=[];for(let i=0;i<=6;i++){const r=lerp(.06,ri,i/6);P.push({x:prof(r)+.003,r,h:false})}
  P.push({x:prof(ri)-.004,r:ri+.004,h:false},{x:prof(ri)-.02,r:ri+.005,h:false})
  lathe(ctx.m('face'),P,{segs,uLen})
  spokes(ctx,{n:a.fins,r0f:a.inner-.04,w0:.016,w1:.024,t0:.02,t1:.016,cr:'tilt',ch:.006,sw:.38,swp:1.2,c:.0015,fl:[0,.006]})
  ring(ctx,{f:.93,w:.022,up:.0035})
 }
}
function wire(ctx){
 const {xJ,rIn,k,segs,fk}=ctx,R=ctx.R,uLen=TAU*.06
 const xo=xJ-.004,xi=xJ-.08
 // hub shell with two flanges
 lathe(ctx.m('face'),fillet([[xi-.02,.044,0],[xi-.004,.046,.002],[xi-.004,.064,.003],[xi+.004,.064,.003],[xi+.006,.046,.002],[xo-.006,.042,.003],[xo-.004,.058,.003],[xo+.004,.058,.003],[xo+.006,.044,.004],[xo+.028,.04,0]].reverse(),fk),{segs:40,uLen})
 const sp=ctx.detail>=2?6:4,thin=memo(GEO,'wire'+sp,()=>new T.CylinderGeometry(.0021,.0021,1,sp,1,true))
 const nip=memo(GEO,'nip',()=>toX(new T.CylinderGeometry(.0032,.0032,.012,6,1)))
 const up=new T.Vector3(0,1,0),A=new T.Vector3(),B=new T.Vector3(),q=new T.Quaternion(),M=new T.Matrix4()
 const rows=[[xo+.002,.056,xJ-.012,.35,0],[xi,.062,xJ-.03,-.3,TAU/72],[xi,.062,xJ-.046,.3,TAU/36]]
 const rr=rIn-.002
 for(const [hx,hr,rx,tw,ph] of rows)for(let i=0;i<24;i++){
  const a=ph+i*TAU/24+(i%2?tw:0)*0,ea=a+(i%2?tw:-tw)
  A.set(hx,hr*cos(a),hr*sin(a));B.set(rx,rr*cos(ea),rr*sin(ea))
  const dir=B.clone().sub(A),len=dir.length();q.setFromUnitVectors(up,dir.normalize())
  M.compose(A.clone().add(B).multiplyScalar(.5),q,new T.Vector3(1,len,1))
  ctx.put('face',thin.clone().applyMatrix4(M))
  if(ctx.detail>=2)ctx.put('hw',place(nip,rx,rr-.003,ea))
 }
 // eared knock-off spinner
 const sx=xo+.03
 lathe(ctx.m('hw'),fillet([[sx+.014,0,0],[sx+.012,.018,.004],[sx,.026,.004],[sx-.004,.032,.004],[sx-.03,.032,0],[sx-.03,0,0]],fk),{segs:32})
 const ear=memo(GEO,'ear',()=>{const b=new T.BoxGeometry(.012,.05,.01,1,1,1);b.translate(0,.05,0);return creased(b,.5)})
 for(let i=0;i<3;i++)ctx.put('hw',place(ear,sx-.015,0,0,i*TAU/3+.3))
}

// ---------------------------------------------------------------- hub, nuts, caps, valve
function nutGeo(detail){
 return memo(GEO,'nut'+detail,()=>{
  const h=toX(new T.CylinderGeometry(.0102,.0102,.012,6,1));h.translate(.006,0,0)
  const parts=[creased(h,.4)]
  if(detail>=2){const t=toX(new T.CylinderGeometry(.006,.0094,.0045,14,1));t.translate(.01425,0,0);parts.push(creased(t,.6))}
  return mergeGeometries(parts)
 })
}
function hub(ctx){
 const {hub:h,lugs,xHub,xTop,rB,rL,segs,fk,detail}=ctx,st=h.st||'boss',segH=max(detail>=2?28:16,round(segs*.56))
 const la=h.la??(ctx.phase+ctx.pitch/2)
 const recess=memo(GEO,'recess',()=>{const c=new T.CircleGeometry(.0128,16);c.rotateY(PI/2);return c})
 const cap=(x,r)=>lathe(ctx.m('cap'),fillet([[x+.0045,0,0],[x+.0038,r*.6,0],[x+.001,r*.95,.003],[x-.004,r,0]],fk),{segs:segH,planar:r})
 const nuts=(x)=>{if(!detail)return;const ng=nutGeo(detail);for(let i=0;i<lugs;i++){const a=la+i*TAU/lugs;ctx.put('dark',place(recess,x+.0004,rL,a));ctx.put('hw',place(ng,x-.004,rL,a))}}
 if(st==='boss'||st==='cl'||st==='bigcap'){
  lathe(ctx.m('face'),fillet([[xTop-.007,CAP_R+.001,0],[xTop,CAP_R+.005,0],[xTop,rB,.0065],[xTop-.022,rB+.002,.004],[ctx.mountX,rB+.004,0]],fk),{segs:segH,uLen:TAU*rB})
 }
 if(st==='boss'){nuts(xTop);cap(xTop,CAP_R)}
 else if(st==='pocket'){
  const rRing=rL-.0148,xr=xHub+ctx.maxCrown+.0016,xp=xHub-.014
  lathe(ctx.m('face'),fillet([[xr-.006,CAP_R+.001,0],[xr,CAP_R+.004,0],[xr,rRing-.002,.004],[xr-.007,rRing,.003],[xp,rRing+.001,0]],fk),{segs:segH,uLen:TAU*rRing})
  lathe(ctx.m('face'),fillet([[xp,rRing,0],[xp,rL+.021,.004],[xp-.016,rL+.025,0]],fk),{segs:segH,uLen:TAU*rL})
  nuts(xp);cap(xr,CAP_R)
 }else if(st==='cl'){
  const x=xTop,hex=memo(GEO,'clhex'+detail,()=>{const c=toX(new T.CylinderGeometry(.037,.037,.022,6,1));c.translate(.015,0,0);c.rotateX(PI/6);return creased(c,.4)})
  lathe(ctx.m('hw'),fillet([[x-.002,.031,0],[x+.004,.033,0],[x+.004,.05,.002],[x-.002,.052,0]],fk),{segs:segH})
  ctx.put('hw',hex.clone().translate(x,0,0))
  lathe(ctx.m('hw'),fillet([[x+.034,.0125,0],[x+.034,.024,.004],[x+.026,.031,.002],[x+.024,.034,0]],fk),{segs:segH})
  lathe(ctx.m('dark'),[{x:x+.0266,r:0,h:false},{x:x+.0266,r:.0126,h:false}],{segs:20})
  const pin=memo(GEO,'clpin',()=>{const t=new T.TorusGeometry(.018,.0018,6,18,PI*1.1);t.rotateY(PI/2);t.translate(x+.036,0,0);return t})
  if(detail)ctx.put('red',place(pin,0,0,0,0.4))
  // drive pegs visible on the boss
  const peg=memo(GEO,'peg',()=>toX(new T.CylinderGeometry(.006,.006,.008,10,1)))
  if(detail)for(let i=0;i<5;i++)ctx.put('dark',place(peg,x+.002,.0615,la+i*TAU/5))
 }else if(st==='bigcap'){
  const r=.072*min(1.15,ctx.k)
  lathe(ctx.m('cap'),fillet([[xTop+.03,0,0],[xTop+.027,r*.55,0],[xTop+.016,r*.88,.006],[xTop+.004,r,.002],[xTop-.004,r+.002,0]],fk),{segs:segH,planar:r})
  lathe(ctx.m('hw'),fillet([[xTop+.0045,r-.003,0],[xTop+.0062,r+.001,.002],[xTop+.001,r+.0045,0]],fk),{segs:segH})
 }
}
function valve(ctx){
 if(!ctx.detail||ctx.g.disc||ctx.g.aero)return
 const g=memo(GEO,'valve',()=>{
  const b=toX(new T.CylinderGeometry(.0032,.0042,.026,8,1));b.translate(.013,0,0)
  const c=toX(new T.CylinderGeometry(.0044,.0044,.01,8,1));c.translate(.031,0,0)
  return [b,c]
 })
 const a=ctx.phase+ctx.pitch*.5+(ctx.g.s?.[0]?.split?0:.0),tilt=.55
 for(const [part,b] of [[g[0],'hw'],[g[1],'dark']]){
  const q=part.clone().rotateZ(-tilt);q.translate(ctx.xJ-.03,ctx.rIn-.006,0);q.rotateX(a);ctx.put(b,q)
 }
}

// ---------------------------------------------------------------- rim assembly
function rimGeometry(id,Dm,Wm,detail,side){
 const key=`rim|${id}|${Dm.toFixed(3)}|${Wm.toFixed(3)}|${detail}|${side}`
 return memo(GEO,key,()=>{
  if(side<0){const b=rimGeometry(id,Dm,Wm,detail,1),bk={};for(const n in b.buckets)bk[n]=mirrorX(b.buckets[n],n==='cap');return {buckets:bk,info:b.info}}
  const d=DESIGN[id],ctx=rimContext(d,Dm,Wm,detail),g=d.g
  barrel(ctx);hub(ctx)
  for(const s of g.s||[])spokes(ctx,s)
  for(const r of g.rings||[])ring(ctx,r)
  if(g.disc)disc(ctx,g.disc)
  if(g.aero)aero(ctx,g.aero)
  if(g.wire)wire(ctx)
  valve(ctx)
  for(const b in ctx.ms){const geo=ctx.ms[b].geo();if(geo)ctx.put(b,geo)}
  const buckets={};let tris=0
  for(const b in ctx.buckets){
   const list=ctx.buckets[b].map(x=>x.index?x:mergeVertices(x))
   const m=list.length>1?mergeGeometries(list):list[0];m.computeBoundingSphere();buckets[b]=m
   tris+=m.index.count/3
   for(const x of list)if(x!==m)x.dispose()
  }
  return {buckets,info:{tris,mountX:ctx.mountX,brakeX:ctx.brakeX,clearR:ctx.clearR,xFace:ctx.xFace,lipDepth:ctx.dish,concave:ctx.cd}}
 })
}

// ---------------------------------------------------------------- textures
function cv(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')]}
function tex(c,o={}){const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=o.wrap===false?T.ClampToEdgeWrapping:T.RepeatWrapping;t.anisotropy=o.aniso??8;if(o.srgb)t.colorSpace=T.SRGBColorSpace;if(o.repeat)t.repeat.set(...o.repeat);t.needsUpdate=true;return t}
function rng(seed){let s=seed>>>0||1;return ()=>(s=(s*1664525+1013904223)>>>0)/4294967296}
function normalFromHeight(hc,strength){
 const w=hc.width,h=hc.height,src=hc.getContext('2d').getImageData(0,0,w,h).data,[oc,og]=cv(w,h),img=og.createImageData(w,h),o=img.data
 const H=(x,y)=>src[(((y+h)%h)*w+((x+w)%w))*4]/255
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const dx=(H(x+1,y)-H(x-1,y))*strength,dy=(H(x,y+1)-H(x,y-1))*strength,l=hypot(dx,dy,1),i=(y*w+x)*4
  o[i]=(-dx/l*.5+.5)*255;o[i+1]=(dy/l*.5+.5)*255;o[i+2]=(1/l*.5+.5)*255;o[i+3]=255
 }
 og.putImageData(img,0,0);return oc
}
function carbonMaps(){
 return memo(TEX,'carbon',()=>{
  const S=256,N=16,c=S/N,[mc,m]=cv(S,S),[hc,hg]=cv(S,S),r=rng(7)
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){
   const warp=((i+j)&3)<2,x0=i*c,y0=j*c
   for(let q=0;q<c;q++){
    const t=(q+.5)/c,b=pow(sin(t*PI),.7),lum=warp?20+86*b:12+38*b,hv=floor(70+150*b)
    m.fillStyle=`rgb(${lum},${lum+1},${lum+4})`;hg.fillStyle=`rgb(${hv},${hv},${hv})`
    if(warp){m.fillRect(x0+q,y0,1,c);hg.fillRect(x0+q,y0,1,c)}else{m.fillRect(x0,y0+q,c,1);hg.fillRect(x0,y0+q,c,1)}
   }
   m.fillStyle=`rgba(255,255,255,${.02+.03*r()})`;m.fillRect(x0,y0,c,c)
  }
  const rep=[1/.064,1/.064]
  return {map:tex(mc,{srgb:true,repeat:rep}),normalMap:tex(normalFromHeight(hc,2.2),{repeat:rep})}
 })
}
function brushedMap(){
 return memo(TEX,'brushed',()=>{
  const [c,g]=cv(64,512),r=rng(3)
  for(let y=0;y<512;y++){const v=floor(150+80*r()+(r()<.04?25:0));g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(0,y,64,1)}
  return tex(c,{repeat:[2,6]})
 })
}
function emblemTex(){
 return memo(TEX,'emblem',()=>{
  const [c,g]=cv(256,256)
  g.fillStyle='#0b0c0e';g.fillRect(0,0,256,256)
  const gr=g.createLinearGradient(0,40,0,216);gr.addColorStop(0,'#f4f6f8');gr.addColorStop(.5,'#9ea3aa');gr.addColorStop(1,'#e7eaee')
  g.strokeStyle=gr;g.lineWidth=9;g.beginPath();g.arc(128,128,104,0,TAU);g.stroke()
  g.lineWidth=2;g.beginPath();g.arc(128,128,92,0,TAU);g.stroke()
  g.fillStyle=gr;g.font='italic 900 98px "Arial Black", Arial, sans-serif';g.textAlign='center';g.textBaseline='middle'
  g.fillText('R9',124,134)
  g.fillStyle='#d32a2a';g.fillRect(70,176,116,7)
  return tex(c,{srgb:true,wrap:false,aniso:4})
 })
}

// ---------------------------------------------------------------- materials
function finishMat(id,color,variant=''){
 const f=WHEEL_FINISHES[id]||WHEEL_FINISHES.silver,fid=WHEEL_FINISHES[id]?id:'silver'
 const col=f.useColor?new T.Color(color??0xb01020).getHexString():''
 return memo(MAT,`fin|${fid}|${col}|${variant}`,()=>{
  const p={metalness:f.metalness??0,roughness:f.roughness??.4,clearcoat:f.clearcoat??0,clearcoatRoughness:f.clearcoatRoughness??0,envMapIntensity:1}
  if(f.useColor)p.color=new T.Color('#'+col);else if(f.color!=null)p.color=new T.Color(f.color)
  if(f.carbon){const c=carbonMaps();p.map=c.map;p.normalMap=c.normalMap;p.normalScale=new T.Vector2(.45,.45);p.color=new T.Color(0xffffff)}
  if(f.brushed){p.roughnessMap=brushedMap();p.anisotropy=f.anisotropy??.6}
  if(f.iridescence){p.iridescence=f.iridescence;p.iridescenceIOR=f.iridescenceIOR;p.iridescenceThicknessRange=f.iridescenceThicknessRange}
  if(variant==='barrel'){p.envMapIntensity=.32;p.roughness=min(1,p.roughness+.15);if(p.color&&!f.carbon)p.color.multiplyScalar(.6);p.clearcoat*=.4}
  const m=new T.MeshPhysicalMaterial(p);m.name='wheel-'+fid+(variant?'-'+variant:'');return m
 })
}
const capMat=()=>memo(MAT,'cap',()=>new T.MeshPhysicalMaterial({map:emblemTex(),metalness:.65,roughness:.26,clearcoat:1,clearcoatRoughness:.04,name:'wheel-cap'}))
const darkMat=()=>memo(MAT,'dark',()=>new T.MeshStandardMaterial({color:0x0b0b0c,roughness:.7,metalness:.2,name:'wheel-dark'}))
const redMat=()=>memo(MAT,'red',()=>new T.MeshPhysicalMaterial({color:0xd0161c,roughness:.3,metalness:.3,clearcoat:1,name:'wheel-red'}))

// ---------------------------------------------------------------- tyre
function tyreDefaults(o){
 const W=o.width??.24,t=o.tyre||{}
 return {tw:clamp(t.width??W+.02,.15,.4),ar:clamp(t.sidewall??.35,.2,.6),lettering:t.lettering||'',letterColor:t.letterColor??'#f2f2f0'}
}
export function tyreOuterRadius(o={}){const R=(o.diameter??.457)/2,t=tyreDefaults(o);return R+t.tw*t.ar}

function treadNormal(){
 return memo(TEX,'tread',()=>{
  const W=256,H=256,[c,g]=cv(W,H)
  g.fillStyle='#fff';g.fillRect(0,0,W,H);g.fillStyle='#000';g.strokeStyle='#000'
  // outer shoulder blocks (lateral grooves) and inner shoulder, slanted for an asymmetric performance tread
  for(let b=0;b<5;b++){
   const x=b*W/5
   g.lineWidth=7;g.beginPath();g.moveTo(x-4,0);g.lineTo(x+10,H*.2);g.stroke()
   g.beginPath();g.moveTo(x+W/10-6,H);g.lineTo(x+W/10+4,H*.79);g.stroke()
   g.lineWidth=2.2;g.beginPath();g.moveTo(x+18,H*.3);g.lineTo(x+30,H*.46);g.stroke()
   g.beginPath();g.moveTo(x+30,H*.56);g.lineTo(x+40,H*.7);g.stroke()
   g.lineWidth=1.6;g.beginPath();g.moveTo(x+20,H*.06);g.lineTo(x+26,H*.15);g.stroke()
  }
  return tex(normalFromHeight(c,4),{})
 })
}
function letterTex(text,color,size,detail){
 return memo(TEX,`letters|${text}|${color}|${size}|${detail}`,()=>{
  const Wc=detail>=2?4096:2048,Hc=detail>=2?128:64,[c,g]=cv(Wc,Hc)
  const {rc,hl}=size,sx=Wc/(TAU*rc),sy=Hc/hl,ratio=sy/sx
  g.fillStyle=color;g.textBaseline='middle';g.textAlign='center'
  const put=(str,u,h,weight)=>{g.save();g.translate(u*Wc,Hc/2);g.scale(1,ratio);g.font=`${weight} ${h*sx}px "Arial Black", Arial, sans-serif`;g.fillText(str,0,0);g.restore()}
  const main=String(text).toUpperCase().slice(0,24)
  put(main,.12,hl*.66,900);put(main,.62,hl*.66,900)
  put(size.code,.36,hl*.34,700);put(size.code,.86,hl*.34,700)
  put('R9 TRACK COMPOUND',.29,hl*.26,700);put('R9 TRACK COMPOUND',.79,hl*.26,700)
  return tex(c,{srgb:true,wrap:false,aniso:8})
 })
}
function tyreGeometry(R,W,tw,ar,detail){
 return memo(GEO,`tyre|${R.toFixed(4)}|${W.toFixed(3)}|${tw.toFixed(3)}|${ar.toFixed(3)}|${detail}`,()=>{
  const H=tw*ar,Ro=R+H,segs=detail>=2?84:detail===1?48:30,xm=tw/2,xe=tw*.41
  const b0={x:W/2-.004,r:R+.002},b1={x:W/2+.0012,r:R+.012},b2={x:W/2+.0045,r:R+.0195}
  const sh={x:xm-.0065,r:Ro-.0155},mid={x:xm,r:lerp(b2.r,sh.r,.42)}
  const e={x:xe,r:Ro-.0022}
  const curve=new T.CatmullRomCurve3([b2,{x:lerp(b2.x,xm,.7),r:lerp(b2.r,mid.r,.5)},mid,{x:xm-.0018,r:lerp(mid.r,sh.r,.55)},sh,{x:lerp(sh.x,e.x,.55),r:lerp(sh.r,e.r,.8)},e].map(p=>new T.Vector3(p.x,p.r,0)),false,'centripetal')
  const ns=detail>=2?12:detail===1?7:5,side=[b0,b1]
  for(const p of curve.getPoints(ns))side.push({x:p.x,r:p.y})
  // tread crown with real circumferential grooves
  const crown=x=>Ro-.0024*(x/xe)**2,gw=.0088,gd=.0068
  const grooves=(tw>.24?[.6,.2,-.2,-.6]:[.48,.02,-.44]).map(f=>f*xe)
  const tread=[];let x=xe
  const flat=(x0,x1)=>{const n=max(1,round((x0-x1)/.03));for(let i=1;i<=n;i++){const xx=lerp(x0,x1,i/n);tread.push({x:xx,r:crown(xx),h:false})}}
  for(const g of grooves){flat(x,g+gw/2);tread[tread.length-1].h=true;tread.push({x:g+gw/2-.0012,r:crown(g)-gd,h:true},{x:g-gw/2+.0012,r:crown(g)-gd,h:true},{x:g-gw/2,r:crown(g-gw/2),h:true});x=g-gw/2}
  flat(x,-xe)
  const outer=side.map(p=>({x:p.x,r:p.r,h:false}))
  const inner=outer.slice().reverse().map(p=>({x:-p.x,r:p.r,h:false}))
  const prof=[...outer,...tread.slice(0,-1),...inner]
  const iA=outer.length-3,iB=outer.length+tread.length-1+2
  const m=new Mesher()
  const mark=lathe(m,prof,{segs,v:(p,i,acc)=>i>=iA&&i<=iB?(acc[i]-acc[iA])/(acc[iB]-acc[iA]):acc[i]})
  const geo=m.geo(),at=i=>{let s=0;for(const [pi,off] of mark)if(pi<=i)s=off;return s}
  const sA=at(iA+1),sB=at(iB+1)
  geo.addGroup(0,sA,0);geo.addGroup(sA,sB-sA,1);geo.addGroup(sB,geo.index.count-sB,0)
  geo.computeBoundingSphere()
  // lettering band on the outer sidewall
  const rc=R+H*.56,hl=clamp(H*.36,.014,.03),r0=rc-hl/2,r1=rc+hl/2
  const xAt=r=>{for(let i=1;i<side.length;i++){const a=side[i-1],b=side[i];if(b.r>=r&&a.r<=r){const t=(r-a.r)/((b.r-a.r)||1);return lerp(a.x,b.x,t)}}return xm}
  const lp=[];for(let i=0;i<=3;i++){const r=lerp(r0,r1,i/3);lp.push({x:xAt(r)+.0011,r,h:false})}
  const lm=new Mesher();lathe(lm,detail>=2?lp:[lp[0],lp[3]],{segs:segs*2,v:p=>(p.r-r0)/(r1-r0)})
  const code=`${round(tw*1000/5)*5}/${round(ar*100/5)*5} ZR${round(R*2/.0254)}`
  return {geo,letters:lm.geo(),size:{rc,hl,code},Ro}
 })
}
const rubberMats=()=>memo(MAT,'rubber',()=>{
 const tn=treadNormal()
 return [
  new T.MeshStandardMaterial({color:0x1c1c1e,roughness:.78,metalness:0,envMapIntensity:.55,name:'tyre-sidewall'}),
  new T.MeshStandardMaterial({color:0x161617,roughness:.88,metalness:0,envMapIntensity:.45,normalMap:tn,normalScale:new T.Vector2(1.2,1.2),name:'tyre-tread'})
 ]
})
function buildTyre(R,W,t,detail,side){
 const tg=tyreGeometry(R,W,t.tw,t.ar,detail),mats=rubberMats().map(m=>m)
 const tread=memo(MAT,'tread|'+tg.Ro.toFixed(3)+'|'+t.tw.toFixed(3),()=>{const m=mats[1].clone();m.normalMap=mats[1].normalMap.clone();m.normalMap.needsUpdate=true;m.normalMap.repeat.set(round(TAU*tg.Ro/.105),1);return m})
 const grp=new T.Group();grp.name='tyre'
 const rub=new T.Mesh(tg.geo,[mats[0],tread]);rub.name='tyre-rubber';rub.castShadow=rub.receiveShadow=true;grp.add(rub)
 if(t.lettering&&detail>0){
  const mat=memo(MAT,`letters|${t.lettering}|${t.letterColor}|${tg.size.code}|${detail}`,()=>new T.MeshStandardMaterial({map:letterTex(t.lettering,t.letterColor,tg.size,detail),alphaTest:.45,roughness:.62,metalness:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,name:'tyre-letters'}))
  const l=new T.Mesh(tg.letters,mat);l.name='tyre-letters';l.receiveShadow=true;grp.add(l)
 }
 if(side<0)grp.rotation.y=PI
 return grp
}

// ---------------------------------------------------------------- brakes
const ROTORS=['plain','drilled','slotted','drilled-slotted','carbon-ceramic']
const CALIPERS={
 '2-pot':{L:.118,lo:-.044,hi:.016,cr:.024,depth:.026,lobes:0,pins:1},
 '4-pot':{L:.152,lo:-.05,hi:.018,cr:.017,depth:.03,lobes:2},
 '6-pot':{L:.19,lo:-.052,hi:.019,cr:.015,depth:.033,lobes:3},
 '8-pot':{L:.232,lo:-.048,hi:.018,cr:.013,depth:.033,lobes:4},
 'monoblock':{L:.2,lo:-.056,hi:.021,cr:.008,depth:.036,lobes:0,plate:1}
}
export const BRAKE_ROTORS=ROTORS,BRAKE_CALIPERS=Object.keys(CALIPERS)
function rotorTex(type,Rr,Ri,detail){
 return memo(TEX,`rotor|${type}|${Rr.toFixed(3)}|${Ri.toFixed(3)}|${detail}`,()=>{
  const S=detail>=2?1024:512,[c,g]=cv(S,S),[ac,ag]=cv(S,S),sc=S/(2*Rr),r=rng(11)
  const P=(rho,ph)=>[S/2-rho*sin(ph)*sc,S/2-rho*cos(ph)*sc]
  const cc=type==='carbon-ceramic'
  g.fillStyle=cc?'#2f3033':'#8b8e93';g.fillRect(0,0,S,S)
  ag.fillStyle='#fff';ag.fillRect(0,0,S,S)
  // machining rings / ceramic mottling
  for(let i=0;i<(cc?2600:220);i++){
   if(cc){const rho=lerp(Ri,Rr,r()),ph=r()*TAU,[x,y]=P(rho,ph),v=floor(30+75*r());g.fillStyle=`rgba(${v},${v},${v+5},.55)`;g.fillRect(x,y,1+3*r(),1+3*r())}
   else{const rho=lerp(Ri,Rr,r()),v=floor(110+70*r());g.strokeStyle=`rgba(${v},${v},${v+3},.18)`;g.lineWidth=1;g.beginPath();g.arc(S/2,S/2,rho*sc,0,TAU);g.stroke()}
  }
  // friction band polish
  const band=g.createRadialGradient(S/2,S/2,Ri*sc,S/2,S/2,Rr*sc)
  band.addColorStop(0,'rgba(0,0,0,.18)');band.addColorStop(.08,'rgba(255,255,255,0)');band.addColorStop(.92,'rgba(255,255,255,.04)');band.addColorStop(1,'rgba(0,0,0,.25)')
  g.fillStyle=band;g.beginPath();g.arc(S/2,S/2,Rr*sc,0,TAU);g.arc(S/2,S/2,Ri*sc,0,TAU,true);g.fill()
  const h=Rr-Ri,hole=.0032,drill=type==='drilled'||type==='drilled-slotted'||cc,slot=type==='slotted'||type==='drilled-slotted'
  const groups=Rr>.17?18:15
  if(slot){
   const n=type==='slotted'?12:groups
   g.lineCap='round'
   for(let i=0;i<n;i++){
    const a0=(i+(drill?.5:0))/n*TAU
    g.strokeStyle='#26272a';g.lineWidth=.0026*sc;g.beginPath()
    const rA=Ri+h*(drill?.18:.12),rB=Ri+h*(drill?.82:.9)
    for(let j=0;j<=12;j++){const rho=lerp(rA,rB,j/12),[x,y]=P(rho,a0+.16*(j/12));j?g.lineTo(x,y):g.moveTo(x,y)}
    g.stroke()
   }
  }
  if(drill){
   for(let i=0;i<groups;i++)for(let j=0;j<3;j++){
    const rho=Ri+h*(.22+.28*j),ph=i/groups*TAU+j*.05,[x,y]=P(rho,ph)
    g.fillStyle=cc?'#1c1d1f':'#3a3b3e';g.beginPath();g.arc(x,y,(hole+.0012)*sc,0,TAU);g.fill()
    ag.fillStyle='#000';ag.beginPath();ag.arc(x,y,hole*sc,0,TAU);ag.fill()
   }
  }
  return {map:tex(c,{srgb:true,wrap:false}),alpha:tex(ac,{wrap:false})}
 })
}
function vaneTex(cc){
 return memo(TEX,'vanes'+(cc?'cc':''),()=>{
  const [c,g]=cv(1024,32);g.fillStyle=cc?'#3e4044':'#7d8085';g.fillRect(0,0,1024,32)
  g.fillStyle='#0c0c0d';for(let i=0;i<48;i++)g.fillRect(i*1024/48+3,9,1024/48*.55,14)
  return tex(c,{srgb:true,wrap:false})
 })
}
function logoTex(text,dark){
 return memo(TEX,`logo|${text}|${dark}`,()=>{
  const [c,g]=cv(512,128);g.clearRect(0,0,512,128)
  g.fillStyle=dark?'#111':'#f6f6f4';g.font='italic 900 92px "Arial Black", Arial, sans-serif';g.textAlign='center';g.textBaseline='middle'
  g.fillText(text,256,70,490)
  return tex(c,{srgb:true,wrap:false,aniso:8})
 })
}
function annulus(m,r0,r1,x,segs,rings,front,uvR){
 const base=m.count
 for(let i=0;i<=rings;i++){const r=lerp(r0,r1,i/rings);for(let j=0;j<=segs;j++){const a=-j/segs*TAU,y=r*cos(a),z=r*sin(a);m.v(x,y,z,front,0,0,.5-z/(2*uvR),.5+y/(2*uvR))}}
 const idx=[];for(let i=0;i<rings;i++)for(let j=0;j<segs;j++){const a=base+i*(segs+1)+j,b=a+segs+1;idx.push(a,b,b+1,a,b+1,a+1)}
 orient(m.p,m.n,idx);for(const q of idx)m.i.push(q)
}
function brakeGeometry(b,R,x0,clearR,detail){
 const type=ROTORS.includes(b.rotor)?b.rotor:'plain',cal=CALIPERS[b.caliper]?b.caliper:'4-pot'
 const maxRr=min(clearR-.022,R-.035),Rr=clamp((b.size??clamp(R*2-.1,.28,.4))/2,.13,maxRr)
 const key=`brake|${type}|${cal}|${Rr.toFixed(4)}|${x0.toFixed(4)}|${detail}`
 return memo(GEO,key,()=>{
  const cc=type==='carbon-ceramic',rt=cc||Rr>.18?.034:.028,Ri=Rr-clamp(Rr*.31,.046,.066),segs=detail>=2?96:detail===1?64:36
  const out={Rr,Ri,rt,type,cal}
  // rotor
  const face=new Mesher();annulus(face,Ri,Rr,x0+rt/2,segs,detail>=2?3:1,1,Rr);annulus(face,Ri,Rr,x0-rt/2,segs,1,-1,Rr)
  out.face=face.geo()
  const edge=new Mesher()
  lathe(edge,[{x:x0+rt/2,r:Rr,h:false},{x:x0-rt/2,r:Rr,h:false}],{segs,v:p=>p.x>x0?1:0})
  lathe(edge,[{x:x0-rt/2,r:Ri,h:false},{x:x0+rt/2,r:Ri,h:false}],{segs,v:p=>p.x>x0?1:0})
  out.edge=edge.geo()
  const core=new Mesher();annulus(core,Ri+.002,Rr-.001,x0+.0015,segs,1,1,Rr);annulus(core,Ri+.002,Rr-.001,x0-.0015,segs,1,-1,Rr)
  out.core=core.geo()
  // hat / bell
  const xh=x0+.044,hat=new Mesher(),fk=detail>=2?2:1
  lathe(hat,fillet([[xh-.012,.036,0],[xh,.04,.003],[xh,Ri-.022,.008],[x0+rt/2+.004,Ri-.014,.004],[x0+rt/2-.002,Ri-.006,.002],[x0,Ri+.004,0]],fk),{segs:detail>=2?48:32,uLen:TAU*.1})
  out.hat=hat.geo()
  const parts=[]
  if(detail){
   const lug=memo(GEO,'hatlug',()=>{const c=new T.CircleGeometry(.0085,12);c.rotateY(PI/2);return c})
   for(let i=0;i<5;i++)parts.push(place(lug,xh+.0003,.0575,i*TAU/5+PI/5))
  }
  out.hatDark=parts.length?mergeGeometries(parts):null
  if(type!=='plain'&&detail){
   const bob=memo(GEO,'bobbin',()=>toX(new T.CylinderGeometry(.0058,.0058,.012,12,1)))
   const n=10,bs=[];for(let i=0;i<n;i++)bs.push(place(bob,x0+rt/2-.002,Ri-.0015,(i+.5)/n*TAU))
   out.bobbins=mergeGeometries(bs)
  }
  // caliper (canonical: centred at the top, outer face +X)
  const C=CALIPERS[cal],sc=clamp(Rr/.18,.8,1.2),L=C.L*sc,ra=Rr+C.lo,rb=Rr+C.hi,rm=(ra+rb)/2
  const pts=[],cr=C.cr,hgt=rb-ra,nC=detail>=2?6:3
  const rr=(s,h)=>{const th=s/rm;return [h*sin(th),h*cos(th)]}
  const corner=(cs,ch,a0)=>{for(let i=0;i<=nC;i++){const a=a0+i/nC*PI/2;pts.push(rr(cs+cr*cos(a),ch+cr*sin(a)))}}
  // walk: top edge right->left? build CCW in (s,h): bottom-left -> bottom-right -> top-right -> top-left
  const hs=L/2,lob=C.lobes,nb=detail>=2?24:10
  for(let i=0;i<=nb;i++){const u=i/nb,s=lerp(-hs+cr,hs-cr,u),bump=lob?.0045*pow(abs(sin(u*lob*PI)),1.5):0;pts.push(rr(s,ra-bump))}
  corner(hs-cr,ra+cr,-PI/2);corner(hs-cr,rb-cr,0)
  for(let i=1;i<nb;i++){const s=lerp(hs-cr,-hs+cr,i/nb);pts.push(rr(s,rb+.002*cos(s/hs*PI/2)))}
  corner(-hs+cr,rb-cr,PI/2);corner(-hs+cr,ra+cr,PI)
  const dd=pts.filter((p,i)=>{const q=pts[(i+1)%pts.length];return hypot(p[0]-q[0],p[1]-q[1])>1e-6})
  const shape=new T.Shape();dd.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y))
  const bev={bevelEnabled:true,bevelThickness:.0055,bevelSize:.005,bevelSegments:detail>=2?3:1,curveSegments:1}
  const body=[],gap=rt/2+.003
  const ob=new T.ExtrudeGeometry(shape,{depth:C.depth,...bev});shapeToWheel(ob,(sx,sy,e)=>x0+gap+e);body.push(creased(ob,.6));ob.dispose()
  const ib=new T.ExtrudeGeometry(shape,{depth:C.depth+.004,...bev});shapeToWheel(ib,(sx,sy,e)=>x0-gap-e);body.push(creased(ib,.6));ib.dispose()
  // bridge over the rotor edge
  const bs=new T.Shape(),bp=[],bw=hs*.82
  for(let i=0;i<=12;i++)bp.push(rr(lerp(-bw,bw,i/12),Rr+.004));for(let i=12;i>=0;i--)bp.push(rr(lerp(-bw,bw,i/12),rb-.002))
  bp.forEach(([x,y],i)=>i?bs.lineTo(x,y):bs.moveTo(x,y))
  const br=new T.ExtrudeGeometry(bs,{depth:2*gap+.01,bevelEnabled:true,bevelThickness:.003,bevelSize:.003,bevelSegments:1,curveSegments:1})
  shapeToWheel(br,(sx,sy,e)=>x0-gap-.005+e);body.push(creased(br,.6));br.dispose()
  const xf=x0+gap+C.depth+.0055   // outer face plane
  if(C.plate){
   const ps=new T.Shape(),pp=[],pw=hs-.016,p0=ra+.012,p1=rb-.01
   for(let i=0;i<=12;i++)pp.push(rr(lerp(-pw,pw,i/12),p0));for(let i=12;i>=0;i--)pp.push(rr(lerp(-pw,pw,i/12),p1))
   pp.forEach(([x,y],i)=>i?ps.lineTo(x,y):ps.moveTo(x,y))
   const pl=new T.ExtrudeGeometry(ps,{depth:.003,bevelEnabled:true,bevelThickness:.0015,bevelSize:.0015,bevelSegments:1,curveSegments:1})
   shapeToWheel(pl,(sx,sy,e)=>xf-.001+e);body.push(creased(pl,.6));pl.dispose()
  }
  out.body=mergeGeometries(body)
  const zf=xf+(C.plate?.0047:0)+.0004
  // logo decal along the arc
  const lm=new Mesher(),lw=hs-cr*.7-.004,l0=ra+hgt*(C.plate?.3:.28),l1=ra+hgt*(C.plate?.74:.7),n=16
  const lb=lm.count
  for(let i=0;i<=1;i++)for(let j=0;j<=n;j++){const s=lerp(-lw,lw,j/n),h=lerp(l0,l1,i),[x,y]=rr(s,h);lm.v(zf,y,-x,1,0,0,j/n,i)}
  const li=[];for(let j=0;j<n;j++){const a=lb+j,b=a+n+1;li.push(a,b,b+1,a,b+1,a+1)};orient(lm.p,lm.n,li);for(const q of li)lm.i.push(q)
  out.logo=lm.geo()
  // dark details: pad edges under the bridge, slide pins, bleed nipples
  const dk=[]
  const pad=new T.Shape(),pp2=[]
  for(let i=0;i<=12;i++)pp2.push(rr(lerp(-hs*.85,hs*.85,i/12),Rr-(Rr-Ri)*.92));for(let i=12;i>=0;i--)pp2.push(rr(lerp(-hs*.85,hs*.85,i/12),Rr+.002))
  pp2.forEach(([x,y],i)=>i?pad.lineTo(x,y):pad.moveTo(x,y))
  for(const sg of [-1,1]){const pg=new T.ExtrudeGeometry(pad,{depth:.0028,bevelEnabled:false,curveSegments:1});shapeToWheel(pg,(sx,sy,e)=>x0+sg*(rt/2+.0002+e));dk.push(creased(pg,.6));pg.dispose()}
  if(C.pins){const pin=toX(new T.CylinderGeometry(.0075,.0075,.03,12,1));for(const sg of [-1,1]){const [x,y]=rr(sg*(hs+.004),rm);const q=pin.clone();q.translate(x0+gap+.012,y,-x);dk.push(q)}}
  if(detail>=2){const nip=new T.CylinderGeometry(.0032,.0032,.012,8,1);for(const sg of [-1,1]){const [x,y]=rr(sg*hs*.6,rb+.006);const q=nip.clone();q.translate(0,0,0);q.rotateX(0);q.translate(x0+gap,y,-x);dk.push(q)}}
  out.dark=mergeGeometries(dk.map(g=>g.index?g:mergeVertices(g)))
  out.xf=xf
  return out
 })
}
const caliperMat=color=>memo(MAT,'caliper|'+new T.Color(color).getHexString(),()=>new T.MeshPhysicalMaterial({color:new T.Color(color),metalness:.12,roughness:.3,clearcoat:1,clearcoatRoughness:.08,name:'brake-caliper'}))
function rotorMats(type){
 return memo(MAT,'rotor|'+type,()=>{
  const cc=type==='carbon-ceramic'
  return {
   edge:new T.MeshStandardMaterial({map:vaneTex(cc),metalness:cc?.3:.75,roughness:cc?.6:.5,name:'rotor-edge'}),
   core:new T.MeshStandardMaterial({color:0x121213,roughness:.9,metalness:.2,name:'rotor-core'}),
   hat:type==='plain'?new T.MeshStandardMaterial({color:0x5f6267,metalness:.75,roughness:.55,name:'rotor-hat'}):new T.MeshPhysicalMaterial({color:cc?0x2a2c30:0x1b1c1f,metalness:.7,roughness:.32,clearcoat:.5,name:'rotor-hat'}),
   bobbin:new T.MeshStandardMaterial({color:0xc9ccd1,metalness:1,roughness:.22,name:'rotor-bobbin'})
  }
 })
}
export function buildBrake(b={},o={}){
 b=b||{};const side=o.side===-1?-1:1,detail=o.detail??2,D=o.rimDiameter??.457,R=D/2,W=o.rimWidth??.24
 const x0=o.x??(W/2+F_AX-.017-.3*(.012+max(0,W-.17)*.45)-.075)
 const clearR=o.clearR??(R-.015)
 const G=brakeGeometry(b,R,x0,clearR,detail),type=G.type,mats=rotorMats(type)
 const g=(geo)=>side<0?memo(GEO,'m|'+geo.uuid,()=>mirrorX(geo,false)):geo
 const gl=(geo)=>side<0?memo(GEO,'m|'+geo.uuid,()=>mirrorX(geo,true)):geo
 const rotor=new T.Group();rotor.name='rotor'
 const tx=rotorTex(type,G.Rr,G.Ri,detail),cc=type==='carbon-ceramic'
 const faceMat=memo(MAT,`rotorface|${type}|${G.Rr.toFixed(3)}|${G.Ri.toFixed(3)}|${detail}`,()=>new T.MeshStandardMaterial({map:tx.map,alphaMap:tx.alpha,alphaTest:.5,metalness:cc?.2:.85,roughness:cc?.68:.4,name:'rotor-face'}))
 const add=(par,geo,mat,name)=>{if(!geo)return;const m=new T.Mesh(geo,mat);m.name=name;m.castShadow=true;m.receiveShadow=true;par.add(m)}
 add(rotor,g(G.face),faceMat,'rotor-face');add(rotor,g(G.edge),mats.edge,'rotor-edge');add(rotor,g(G.core),mats.core,'rotor-core')
 add(rotor,g(G.hat),mats.hat,'rotor-hat');add(rotor,G.hatDark&&g(G.hatDark),darkMat(),'rotor-lugs');add(rotor,G.bobbins&&g(G.bobbins),mats.bobbin,'rotor-bobbins')
 const caliper=new T.Group();caliper.name='caliper'
 const col=new T.Color(b.color??0xc8161c),lum=col.r*.3+col.g*.59+col.b*.11
 add(caliper,g(G.body),caliperMat(col),'caliper-body');add(caliper,g(G.dark),darkMat(),'caliper-details')
 if(b.logo!==''&&detail>0){
  const lmat=memo(MAT,'logo|'+(b.logo??'REDLINE')+'|'+(lum>.55),()=>new T.MeshStandardMaterial({map:logoTex(b.logo??'REDLINE',lum>.55),alphaTest:.45,roughness:.35,metalness:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,name:'caliper-logo'}))
  add(caliper,gl(G.logo),lmat,'caliper-logo')
 }
 caliper.rotation.x=b.angle??-.62
 caliper.userData={rotorRadius:G.Rr,type:G.cal}
 rotor.userData={radius:G.Rr,innerRadius:G.Ri,thickness:G.rt,x:x0,type}
 return {rotor,caliper}
}

// ---------------------------------------------------------------- public builder
export function wheelInfo(id){return WHEELS.find(w=>w.id===id)||null}
export function buildWheel(o={}){
 const d=DESIGN[o.id]||DESIGN['apex-5'],side=o.side===-1?-1:1,detail=o.detail==null?2:clamp(round(o.detail),0,2)
 const Dm=clamp(o.diameter??.457,.33,.62),Wm=clamp(o.width??.24,.15,.38)
 const G=rimGeometry(d.id,Dm,Wm,detail,side)
 const fin=o.finish||d.defaultFinish,lipFin=o.lipFinish||(o.finish&&d.defaultLip===d.defaultFinish?fin:d.defaultLip)
 const color=o.color??0xb01020,lipColor=o.lipColor??color
 const bf=d.g.barrel||(d.g.three||d.g.lip==='dish'||d.g.lip==='step'?lipFin:fin),bc=d.g.barrel?color:(bf===lipFin?lipColor:color)
 const mat={face:finishMat(fin,color),accent:finishMat('machined'),lip:finishMat(lipFin,lipColor),barrel:finishMat(bf,bc,'barrel'),
  hw:finishMat(o.hardware||d.g.hw||(/black/.test(fin)?'black-chrome':'chrome')),cap:capMat(),dark:darkMat(),red:redMat()}
 const group=new T.Group();group.name='wheel'
 const rim=new T.Group();rim.name='rim'
 for(const b of ['barrel','lip','face','accent','hw','cap','dark','red']){
  const geo=G.buckets[b];if(!geo)continue
  const m=new T.Mesh(geo,mat[b]);m.name='rim-'+b;m.castShadow=true;m.receiveShadow=true;rim.add(m)
 }
 group.add(rim)
 let outer=Dm/2
 if(o.tyre!==false){
  const t=tyreDefaults(o),ty=buildTyre(Dm/2,Wm,t,detail,side);group.add(ty);outer=Dm/2+t.tw*t.ar
 }
 let brake=null
 if(o.brake!==false&&o.brake!==null){
  brake=buildBrake(o.brake||{},{rimDiameter:Dm,rimWidth:Wm,side,detail,x:G.info.brakeX,clearR:G.info.clearR})
  group.add(brake.rotor,brake.caliper)
 }
 let tris=0;group.traverse(m=>{if(m.isMesh)tris+=(m.geometry.index?m.geometry.index.count:m.geometry.attributes.position.count)/3})
 group.userData={wheel:d.id,family:d.family,side,detail,rimRadius:Dm/2,outerRadius:outer,
  mountX:side*G.info.mountX,brakeX:side*G.info.brakeX,clearR:G.info.clearR,lipDepth:G.info.lipDepth,rimTris:G.info.tris,tris,
  materials:mat,rotor:brake?.rotor||null,caliper:brake?.caliper||null}
 return group
}
