// Premium wraps and finishes with a rarity ladder (Common -> Prestige).
// Every wrap is a real shader layer on the car's own paint material (MeshPhysicalMaterial):
// it rewrites base colour, metalness, roughness, the base and clearcoat normals and (for a few
// legendary wraps) emission. Patterns are evaluated in car space, so they run continuously
// across separately modelled panels. One uber-shader per material: the wrap is a uniform
// (rwId), so switching wraps never recompiles.
//
//   installWraps(mat)                 optional, at load time: compiles the hook up front
//   applyWrap(mat, id, opts)          id from WRAP_LIST, or null / 'none' to remove
//   updateWraps(time, carBody)        once per frame (time in seconds) for each wrapped car
//   wrapPreviewCSS(id, opts)          CSS background for menu swatches
import * as T from './lib/three.module.min.js'
import {addHook} from './paint.js?v=2'

// ------------------------------------------------------------------ catalogue
export const RARITY={
 common:{id:'common',name:'Common',color:'#9aa3ad',rank:0,gradient:'linear-gradient(135deg,#7d868f,#b9c1c9)'},
 uncommon:{id:'uncommon',name:'Uncommon',color:'#3fbf5f',rank:1,gradient:'linear-gradient(135deg,#238a40,#5fe07f)'},
 rare:{id:'rare',name:'Rare',color:'#2f8bff',rank:2,gradient:'linear-gradient(135deg,#1857c9,#5aa8ff)'},
 epic:{id:'epic',name:'Epic',color:'#a04dff',rank:3,gradient:'linear-gradient(135deg,#6a1fd1,#c58cff)'},
 legendary:{id:'legendary',name:'Legendary',color:'#ffb21f',rank:4,gradient:'linear-gradient(135deg,#d97b00,#ffd36b)'},
 mythic:{id:'mythic',name:'Mythic',color:'#ff3d3d',rank:5,gradient:'linear-gradient(135deg,#b3001b,#ff6b4a)'},
 // 'color' is a usable CSS colour; 'gradient' is the iridescent badge fill.
 prestige:{id:'prestige',name:'Prestige',color:'#e6d6ff',rank:6,iridescent:true,
  gradient:'linear-gradient(120deg,#ff8fd8,#ffd86b 22%,#7dffcf 44%,#6bb8ff 66%,#c88bff 88%,#ff8fd8)'}
}

// Achievements referenced by req.achievement. The economy decides when each is earned.
export const WRAP_ACHIEVEMENTS=[
 {id:'clean-sweep',name:'Clean Sweep',desc:'Finish a traffic run of 5 minutes or more without a collision.'},
 {id:'max-combo',name:'Max Combo',desc:'Reach the 10x traffic multiplier (a 75-car streak).'},
 {id:'needle-threader',name:'Needle Threader',desc:'500 close or precision passes (lifetime).'},
 {id:'millionaire',name:'Quarter Millionaire',desc:'Earn 250,000 RT in total (lifetime).'},
 {id:'double-ton',name:'Double Ton',desc:'Reach 320 km/h (200 mph).'},
 {id:'stargazer',name:'Stargazer',desc:'Drive 100 km at night.'},
 {id:'marathon',name:'Marathon',desc:'Drive 1,000 km in total.'},
 {id:'red-hot',name:'Red Hot',desc:'Make the brake rotors glow red-hot with repeated hard stops.'},
 {id:'storm-chaser',name:'Storm Chaser',desc:'Drive 50 km in Storm weather.'},
 {id:'collector',name:'Collector',desc:'Own 25 different wraps.'},
 {id:'podium-sweep',name:'Podium Sweep',desc:'Win a gold medal in every event type.'}
]

// sid is the shader id. Keep it stable: it is what a material uniform stores.
// color / color2: defaults (colorable wraps let the player change them). flake: how much of the
// paint's own metallic flake (paint.js) shows through (0 = none).
const W=(sid,id,name,rarity,price,level,req,o={})=>({sid,id,name,rarity,price,level,req,animated:false,colorable:false,...o})
export const WRAP_LIST=[
 W(1,'gloss','Gloss Wrap','common',1200,1,{desc:'Level 1'},{colorable:true,color:'#c8102e',desc:'High-gloss cast vinyl in any colour, with a deep clear finish.'}),
 W(2,'matte','Matte Wrap','common',1200,1,{desc:'Level 1'},{colorable:true,color:'#2b2e33',desc:'Flat, non-reflective vinyl that soaks up light.'}),
 W(3,'satin','Satin Wrap','common',1500,2,{desc:'Level 2'},{colorable:true,color:'#5d6b78',desc:'Soft metallic satin sheen between gloss and matte.'}),
 W(4,'two-tone','Two-Tone','common',2000,3,{desc:'Level 3'},{colorable:true,color:'#d9dbdd',color2:'#141518',desc:'Coachbuilt two-tone: upper body, bonnet and roof over a contrasting lower body, split along the shoulder line with a gold pinstripe.'}),
 W(5,'camo-woodland','Woodland Camo','uncommon',2500,4,{desc:'Level 4'},{desc:'Four-colour woodland camouflage with crisp organic shapes.'}),
 W(6,'camo-urban','Urban Digital Camo','uncommon',2800,5,{desc:'Level 5'},{desc:'Pixelated grey-scale digital camouflage.'}),
 W(7,'camo-arctic','Arctic Splinter Camo','uncommon',2800,6,{desc:'Level 6'},{desc:'Angular ice-white and steel splinter camouflage.'}),
 W(8,'checker','Chequered Fade','uncommon',3000,7,{desc:'Level 7'},{colorable:true,color:'#111214',color2:'#f2f2f2',desc:'Chequered flag squares that break up toward the nose.'}),
 W(9,'gradient','Gradient Fade','uncommon',3200,8,{desc:'Level 8'},{colorable:true,color:'#ff2d55',color2:'#1a1fd6',flake:.6,desc:'Metallic two-colour fade along the body.'}),
 W(10,'livery','Racing Livery','uncommon',3500,9,{desc:'Level 9'},{colorable:true,color:'#f3f3f1',color2:'#d0101c',desc:'Twin centre stripes and side bands with pinstripes.'}),
 W(11,'brushed-alu','Brushed Aluminium','rare',4000,10,{desc:'Level 10'},{desc:'Real brushed-metal grain running nose to tail.'}),
 W(12,'hex','Hex Grid','rare',4200,11,{desc:'Level 11'},{colorable:true,color:'#2a3138',color2:'#c9ced4',desc:'Honeycomb cells with machined metallic borders.'}),
 W(13,'brushed-ti','Brushed Titanium','rare',4500,12,{desc:'Level 12'},{desc:'Warm, dark titanium with a fine brushed grain.'}),
 W(14,'chrome','Mirror Chrome','rare',3500,13,{desc:'Level 13'},{desc:'Full mirror chrome film.'}),
 W(15,'colour-shift','Colour-Shift Pearl','rare',5000,14,{desc:'Level 14'},{colorable:true,color:'#5a1fd0',color2:'#0fcf9a',flake:.8,desc:'Pearlescent flip between two colours with viewing angle.'}),
 W(16,'marble','Polished Marble','rare',5500,15,{desc:'Level 15'},{colorable:true,color:'#ecebe6',color2:'#5f6168',desc:'Polished stone with natural veining. Try black and white for Nero Marquina.'}),
 W(17,'glitch','Glitch','epic',6500,16,{desc:'Level 16'},{animated:true,colorable:true,color:'#00e5ff',color2:'#ff2bd6',desc:'Corrupted-signal slices and RGB split that jump in real time.'}),
 W(18,'black-chrome','Black Chrome','epic',6000,17,{desc:'Level 17'},{desc:'Smoked dark mirror chrome under clear.'}),
 W(19,'forged','Forged Carbon','epic',6500,18,{desc:'Level 18'},{desc:'Chopped-fibre forged composite with shifting chunk sheen.'}),
 W(20,'carbon','Carbon Fibre Twill','epic',7500,20,{desc:'Level 20'},{desc:'2x2 twill weave with directional fibre sheen under a deep clear.'}),
 W(21,'gold-chrome','Gold Chrome','epic',7000,19,{desc:'Level 19'},{desc:'Mirror-polished gold film.'}),
 W(22,'rose-gold','Rose-Gold Chrome','epic',7000,19,{desc:'Level 19'},{desc:'Mirror-polished rose-gold film.'}),
 W(23,'forged-premium','Premium Forged Carbon','legendary',15000,40,{achievement:'clean-sweep',desc:'Level 40 and Clean Sweep'},{colorable:true,color:'#e0303a',desc:'Large-flake forged carbon shot through with metallic tracer fibres in your colour.'}),
 W(24,'legend-shift','Legendary Colour-Shift','legendary',25000,42,{achievement:'needle-threader',desc:'Level 42 and Needle Threader'},{flake:1,desc:'Full-spectrum chameleon: emerald, teal, violet and copper flip with every angle.'}),
 W(25,'forged-gold','Forged Gold Carbon','legendary',30000,44,{achievement:'max-combo',desc:'Level 44 and Max Combo'},{desc:'Forged carbon inlaid with hand-laid gold-leaf flakes.'}),
 W(26,'liquid-gold','Liquid Gold','legendary',40000,46,{achievement:'millionaire',desc:'Level 46 and Quarter Millionaire'},{animated:true,desc:'Polished molten gold with slow, flowing ripples.'}),
 W(27,'liquid-mercury','Liquid Mercury','legendary',50000,48,{achievement:'double-ton',desc:'Level 48 and Double Ton'},{animated:true,desc:'Mirror-silver liquid metal that rolls across the body.'}),
 W(28,'black-diamond','Black Diamond','legendary',60000,50,{achievement:'clean-sweep',mastery:5,desc:'Level 50, Clean Sweep and Mastery 5 on this car'},{desc:'Near-black faceted crystal that glints as the light moves.'}),
 W(29,'aurora','Aurora','mythic',80000,75,{achievement:'stargazer',mastery:6,desc:'Level 75, Stargazer and Mastery 6 on this car'},{animated:true,desc:'Drifting iridescent ribbons of northern light.'}),
 W(30,'galaxy','Galaxy','mythic',100000,78,{achievement:'marathon',mastery:7,desc:'Level 78, Marathon and Mastery 7 on this car'},{animated:true,desc:'Deep-space nebula with drifting gas and twinkling stars.'}),
 W(31,'molten-core','Molten Core','mythic',150000,82,{achievement:'red-hot',mastery:8,desc:'Level 82, Red Hot and Mastery 8 on this car'},{animated:true,desc:'Cooled basalt plates over living lava that flows and glows in the cracks.'}),
 W(32,'electric-storm','Electric Storm','mythic',200000,86,{achievement:'storm-chaser',mastery:9,desc:'Level 86, Storm Chaser and Mastery 9 on this car'},{animated:true,desc:'Storm-cloud metal crawling with branching lightning.'}),
 W(33,'dark-matter','Dark Matter','mythic',300000,90,{achievement:'collector',mastery:10,desc:'Level 90, Collector and Mastery 10 on this car'},{animated:true,desc:'Swirling black-violet energy with a faint inner glow.'}),
 W(34,'prestige-obsidian','Prestige Obsidian','prestige',500000,1,{prestige:1,mastery:10,achievement:'podium-sweep',desc:'Prestige 1, Podium Sweep and Mastery 10 on this car'},{animated:true,desc:'Volcanic black glass with a deep iridescent sheen and fine gold veins.'})
]
export const WRAPS_BY_ID=Object.fromEntries(WRAP_LIST.map(w=>[w.id,w]))
export function getWrap(id){return WRAPS_BY_ID[id]||null}
const S=Object.fromEntries(WRAP_LIST.map(w=>[w.id,w.sid]))

// ------------------------------------------------------------------ GLSL
const VERT_PARS=`
uniform mat4 rwCarInv;varying vec3 rwObj;varying vec3 rwObjN;`
const VERT_MAIN=`
rwObj=(rwCarInv*modelMatrix*vec4(transformed,1.)).xyz;
rwObjN=mat3(rwCarInv)*(mat3(modelMatrix)*objectNormal);`

const FRAG_PARS=`
uniform mat4 rwCarInv;uniform mat3 rwCarRot;varying vec3 rwObj;varying vec3 rwObjN;
uniform int rwId;uniform float rwTime;uniform vec3 rwColor;uniform vec3 rwColor2;uniform float rwScale;
uniform vec3 rwSize;uniform vec3 rwCenter;uniform float rwSplit;uniform float rwFlip;
#define RWL(r,g,b) pow(vec3(r,g,b),vec3(2.2))
uvec3 rwPcg(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 rwH3(vec3 c){return vec3(rwPcg(uvec3(ivec3(c))))*(1./4294967295.);}
vec3 rwGr(vec3 c){return rwH3(c)*2.-1.;}
float rwNoise(vec3 x){
 vec3 i=floor(x),f=fract(x),u=f*f*f*(f*(f*6.-15.)+10.);
 float a=dot(rwGr(i),f),b=dot(rwGr(i+vec3(1,0,0)),f-vec3(1,0,0)),c=dot(rwGr(i+vec3(0,1,0)),f-vec3(0,1,0)),d=dot(rwGr(i+vec3(1,1,0)),f-vec3(1,1,0)),
  e=dot(rwGr(i+vec3(0,0,1)),f-vec3(0,0,1)),g=dot(rwGr(i+vec3(1,0,1)),f-vec3(1,0,1)),h=dot(rwGr(i+vec3(0,1,1)),f-vec3(0,1,1)),k=dot(rwGr(i+vec3(1,1,1)),f-vec3(1,1,1));
 return mix(mix(mix(a,b,u.x),mix(c,d,u.x),u.y),mix(mix(e,g,u.x),mix(h,k,u.x),u.y),u.z);
}
// gradient noise with analytic derivatives: (value, d/dx, d/dy, d/dz)
vec4 rwNoiseD(vec3 x){
 vec3 i=floor(x),f=fract(x),u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);
 vec3 ga=rwGr(i),gb=rwGr(i+vec3(1,0,0)),gc=rwGr(i+vec3(0,1,0)),gd=rwGr(i+vec3(1,1,0)),ge=rwGr(i+vec3(0,0,1)),gf=rwGr(i+vec3(1,0,1)),gg=rwGr(i+vec3(0,1,1)),gh=rwGr(i+vec3(1,1,1));
 float va=dot(ga,f),vb=dot(gb,f-vec3(1,0,0)),vc=dot(gc,f-vec3(0,1,0)),vd=dot(gd,f-vec3(1,1,0)),ve=dot(ge,f-vec3(0,0,1)),vf=dot(gf,f-vec3(1,0,1)),vg=dot(gg,f-vec3(0,1,1)),vh=dot(gh,f-vec3(1,1,1));
 float k1=vb-va,k2=vc-va,k3=ve-va,k4=va-vb-vc+vd,k5=va-vc-ve+vg,k6=va-vb-ve+vf,k7=-va+vb+vc-vd+ve-vf-vg+vh;
 return vec4(va+u.x*k1+u.y*k2+u.z*k3+u.x*u.y*k4+u.y*u.z*k5+u.z*u.x*k6+u.x*u.y*u.z*k7,
  ga+u.x*(gb-ga)+u.y*(gc-ga)+u.z*(ge-ga)+u.x*u.y*(ga-gb-gc+gd)+u.y*u.z*(ga-gc-ge+gg)+u.z*u.x*(ga-gb-ge+gf)+u.x*u.y*u.z*(-ga+gb+gc-gd+ge-gf-gg+gh)
  +du*(vec3(k1,k2,k3)+u.yzx*vec3(k4,k5,k6)+u.zxy*vec3(k6,k4,k5)+k7*u.yzx*u.zxy));
}
float rwFbm(vec3 p,int o){float s=0.,a=.5;for(int i=0;i<5;i++){if(i>=o)break;s+=a*rwNoise(p);p=p*2.03+vec3(1.7,9.2,5.3);a*=.5;}return s;}
vec4 rwFbmD(vec3 p,int o){vec4 s=vec4(0.);float a=.5,f=1.;for(int i=0;i<4;i++){if(i>=o)break;vec4 n=rwNoiseD(p);s+=a*vec4(n.x,n.yzw*f);p=p*2.03+vec3(1.7,9.2,5.3);f*=2.03;a*=.5;}return s;}
// 3D Voronoi: F1, F2 (cell units) and the nearest cell's id
void rwVoro(vec3 x,out float f1,out float f2,out vec3 id){
 vec3 i=floor(x),f=fract(x);f1=8.;f2=8.;id=i;
 for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int k=-1;k<=1;k++){
  vec3 b=vec3(float(k),float(y),float(z)),r=b+rwH3(i+b)-f;float d=dot(r,r);
  if(d<f1){f2=f1;f1=d;id=i+b;}else if(d<f2)f2=d;
 }
 f1=sqrt(f1);f2=sqrt(f2);
}
vec3 rwTan(vec3 g,vec3 n){return g-n*dot(g,n);}
float rwSt(float th,float v){float w=fwidth(v)*.75+1e-4;return smoothstep(th-w,th+w,v);}
float rwFade(float pix,float size){return 1.-smoothstep(.35,1.,pix/size);}
vec3 rwFlake(vec3 p,vec3 n,float pix,float dens,float amp){return rwTan(rwH3(floor(p*dens))*2.-1.,n)*amp*rwFade(pix,1./dens);}
// filtered checkerboard (0/1)
float rwChecker(vec2 p){vec2 w=fwidth(p)+1e-4;vec2 i=2.*(abs(fract((p-.5*w)*.5)-.5)-abs(fract((p+.5*w)*.5)-.5))/w;return .5-.5*i.x*i.y;}
// hexagonal tiling: xy cell id, z distance to the cell border (0 on the border)
vec3 rwHex(vec2 p){
 vec2 q=vec2(p.x*1.1547005,p.y+p.x*.5773503),pi=floor(q),pf=fract(q);
 float v=mod(pi.x+pi.y,3.),ca=step(1.,v),cb=step(2.,v);vec2 ma=step(pf.xy,pf.yx);
 return vec3(pi+ca-cb*ma,dot(ma,1.-pf.yx+ca*(pf.x+pf.y-1.)+cb*(pf.yx-2.*pf.xy)));
}
// Kajiya-Kay fibre sheen: bright when the fibre runs across the half vector
float rwSheen(vec3 fib,vec3 H,float e){float d=dot(fib,H);return pow(sqrt(max(1.-d*d,0.)),e);}
vec3 rwLava(float x){return mix(mix(vec3(.3,.012,.0),vec3(1.,.2,.015),smoothstep(0.,.6,x)),vec3(1.,.72,.3),smoothstep(.6,1.25,x));}

void rwForged(vec3 p,vec3 n,vec3 H,float pix,float cell,out vec3 col,out vec3 dB,out vec3 id,out float edge,out float st,out float fd){
 vec3 fp=p/cell;
 fp+=2.2*vec3(rwNoise(fp*.13),rwNoise(fp*.13+vec3(5.1)),rwNoise(fp*.13+vec3(9.7)));
 fp+=.75*vec3(rwNoise(fp*1.2+vec3(2.)),rwNoise(fp*1.2+vec3(6.)),rwNoise(fp*1.2+vec3(4.)));
 float f1,f2;rwVoro(fp*vec3(1.,1.,.5),f1,f2,id);edge=f2-f1;
 vec3 h=rwH3(id+vec3(19.));
 vec3 fib=normalize(rwTan(rwH3(id+vec3(5.))*2.-1.+vec3(0.,0.,1.2),n)+n*.02);
 fd=rwFade(pix,cell*.1);
 vec3 perp=normalize(cross(n,fib)+vec3(1e-4));
 // long fibre bundles inside each flake
 st=clamp(rwNoise(vec3(dot(fp,perp)*11.,dot(fp,fib)*1.6,h.z*9.))*.9+.5,0.,1.);
 float sh=rwSheen(normalize(fib+perp*(st-.5)*.35),H,5.);
 col=vec3(.005+.016*h.x*h.x)+RWL(.38,.385,.4)*sh*(.12+.88*h.y*h.y)*mix(.75,.2+1.4*st*st,fd);
 col*=mix(.75,1.,smoothstep(0.,.04+pix/cell,edge));
 dB=rwTan(rwH3(id+vec3(31.))*2.-1.,n)*.06;
}

void rwEval(vec3 p,vec3 n,vec3 V,float ndv,float pix,inout vec3 col,inout float met,inout float rgh,inout float cc,inout float ccr,inout vec3 dB,inout vec3 dC,inout vec3 em){
 float t=rwTime,Sc=max(rwScale,.05);
 vec3 c1=rwColor,c2=rwColor2;
 vec3 q=(p-rwCenter)/max(rwSize,vec3(.1));
 float yN=q.y+.5,zN=q.z*rwFlip;
 vec3 an=abs(n);
 vec3 H=normalize(V+vec3(0.,1.,0.)); // key light ~ overhead
 vec2 uv;vec3 eu,ev;
 if(an.x>=an.y&&an.x>=an.z){uv=p.zy;eu=vec3(0,0,1);ev=vec3(0,1,0);}
 else if(an.y>=an.z){uv=p.zx;eu=vec3(0,0,1);ev=vec3(1,0,0);}
 else{uv=p.xy;eu=vec3(1,0,0);ev=vec3(0,1,0);}
 float peel=rwFade(pix,.012);
 vec4 op=rwNoiseD(p*38.);vec3 orange=-rwTan(op.yzw,n)*.008*peel;
 int id=rwId;
 if(id==${S.gloss}){
  col=c1;met=.02;rgh=.3;cc=1.;ccr=.03;dC=orange;
 }else if(id==${S.matte}){
  vec4 m=rwNoiseD(p*240.);
  col=c1*(1.+.04*m.x);met=0.;rgh=.7;cc=0.;ccr=.6;dB=-rwTan(m.yzw,n)*.05*rwFade(pix,.004);
 }else if(id==${S.satin}){
  col=c1;met=.35;rgh=.38;cc=.45;ccr=.3;dB=rwFlake(p,n,pix,900.,.12);
 }else if(id==${S['two-tone']}){
  float sy=rwCenter.y+(rwSplit-.5)*rwSize.y,d=p.y-sy,aa=pix*.7+1e-4;
  float up=max(smoothstep(-aa,aa,d),rwSt(.55,n.y)*smoothstep(-aa,aa,d+.4));
  col=mix(c1,c2,up);
  float pin=(1.-smoothstep(.0035-aa,.0035+aa,abs(d+.012)))*(1.-smoothstep(.4,.55,an.y));
  col=mix(col,RWL(.86,.68,.33),pin);met=mix(.04,1.,pin);rgh=mix(.3,.22,pin);cc=1.;ccr=.03;dC=orange;
 }else if(id==${S['camo-woodland']}){
  vec3 cp=p*(1.25/Sc);
  cp+=.55*vec3(rwNoise(cp*.8+vec3(3.1)),rwNoise(cp*.8+vec3(7.7)),rwNoise(cp*.8+vec3(11.3)));
  float a=rwFbm(cp,3),b=rwFbm(cp*1.15+vec3(17.),3),c=rwFbm(cp*1.6+vec3(41.),3);
  col=RWL(.56,.5,.36);
  col=mix(col,RWL(.27,.34,.18),rwSt(.0,a));
  col=mix(col,RWL(.36,.24,.15),rwSt(.12,b));
  col=mix(col,RWL(.1,.1,.08),rwSt(.2,c));
  met=0.;rgh=.6;cc=.2;ccr=.4;
 }else if(id==${S['camo-urban']}){
  float px=.03*Sc;
  vec3 c0=(floor(p/px)+.5)*px,c3=(floor(p/(px*3.))+.5)*px*3.;
  float a=rwFbm(c3*1.4,3)+.3*rwNoise(c0*3.3),b=rwFbm(c0*1.9+vec3(23.),2)+.25*rwNoise(c3*2.4+vec3(5.));
  col=RWL(.74,.76,.77);
  if(a>.04)col=RWL(.5,.53,.56);
  if(b>.1)col=RWL(.3,.33,.36);
  if(a<-.16||b<-.22)col=RWL(.12,.13,.15);
  met=.05;rgh=.55;cc=.3;ccr=.3;
 }else if(id==${S['camo-arctic']}){
  vec3 sp=p*vec3(2.,2.8,1.)/Sc;float f1,f2;vec3 ci;
  rwVoro(sp,f1,f2,ci);float h=rwH3(ci+vec3(3.)).x;
  col=h<.42?RWL(.93,.95,.96):h<.74?RWL(.74,.8,.86):h<.9?RWL(.47,.55,.64):RWL(.24,.27,.31);
  rwVoro(sp*2.2+vec3(7.),f1,f2,ci);float h2=rwH3(ci+vec3(9.)).x;
  if(h2>.82)col=RWL(.2,.23,.27);else if(h2>.7)col=RWL(.6,.68,.76);
  met=.1;rgh=.42;cc=.4;ccr=.25;
 }else if(id==${S.checker}){
  vec2 g=uv/(.11*Sc);
  float ch=rwChecker(g);
  float r=rwH3(vec3(floor(g),floor(an.x*1.5)+4.*floor(an.y*1.5))).x;
  float keep=smoothstep(-.3,.3,zN);
  float on=ch*step(r,keep*1.1-.05);
  col=mix(c1,c2,on);met=.02;rgh=.3;cc=1.;ccr=.03;dC=orange;
 }else if(id==${S.gradient}){
  float g=smoothstep(-.42,.42,zN*.9+q.y*.35);
  col=mix(c1,c2,g);met=.5;rgh=.3;cc=1.;ccr=.03;dB=rwFlake(p,n,pix,800.,.2);dC=orange;
 }else if(id==${S.livery}){
  float aa=pix*.7+1e-4,ax=abs(p.x-rwCenter.x);
  float s1=smoothstep(.05-aa,.05+aa,ax)*(1.-smoothstep(.21-aa,.21+aa,ax));
  float pn=smoothstep(.235-aa,.235+aa,ax)*(1.-smoothstep(.25-aa,.25+aa,ax));
  float side=smoothstep(.55,.75,an.x);
  float yc=rwCenter.y+rwSize.y*(-.12-.1*zN),dy=abs(p.y-yc);
  float sb=(1.-smoothstep(.07-aa,.07+aa,dy))*side;
  float sp=smoothstep(.088-aa,.088+aa,dy)*(1.-smoothstep(.1-aa,.1+aa,dy))*side;
  col=mix(c1,c2,max(s1,sb));col=mix(col,RWL(.07,.07,.08),max(pn,sp));
  met=.03;rgh=.3;cc=1.;ccr=.03;dC=orange;
 }else if(id==${S['brushed-alu']}||id==${S['brushed-ti']}){
  bool al=id==${S['brushed-alu']};
  float fa=rwFade(pix,.0025),fb=rwFade(pix,.008);
  vec4 s1=rwNoiseD(p*vec3(650.,650.,3.)/Sc),s2=rwNoiseD(p*vec3(160.,160.,1.2)/Sc+vec3(9.));
  float s=s1.x*fa*.6+s2.x*fb*.5;
  col=(al?RWL(.88,.89,.9):RWL(.57,.55,.53))*(1.+.12*s);
  met=1.;rgh=(al?.26:.3)+.07*s;cc=.6;ccr=.12;
  dB=-rwTan(vec3(s1.y,s1.z,0.)*fa*.6+vec3(s2.y,s2.z,0.)*fb*.4,n)*.05;
 }else if(id==${S.hex}){
  vec3 hx=rwHex(uv/(.045*Sc));
  float e=hx.z,aa=fwidth(e)+1e-4;
  float r=rwH3(vec3(hx.xy,7.)).x;
  float border=1.-smoothstep(.07-aa,.07+aa,e);
  vec3 cell=c1*(.75+.5*r)*(.82+.18*smoothstep(.07,.3,e));
  col=mix(cell,c2,border);met=mix(.35,1.,border);rgh=mix(.3,.2,border);cc=1.;ccr=.03;dC=orange;
 }else if(id==${S.chrome}||id==${S['black-chrome']}||id==${S['gold-chrome']}||id==${S['rose-gold']}){
  col=id==${S.chrome}?RWL(.97,.97,.98):id==${S['black-chrome']}?RWL(.33,.34,.36):id==${S['gold-chrome']}?RWL(1.,.86,.56):RWL(.98,.79,.72);
  vec4 w=rwNoiseD(p*2.4);
  met=1.;rgh=.04;cc=id==${S['black-chrome']}?1.:0.;ccr=.02;dB=-rwTan(w.yzw,n)*.008;
  if(id==${S.chrome}||id==${S['black-chrome']}){float m=max(max(c1.r,c1.g),max(c1.b,1e-3));col*=mix(vec3(1.),c1/m,.85);}
 }else if(id==${S['colour-shift']}){
  float f=1.-ndv;
  col=mix(c1,c2,smoothstep(.1,.68,f));met=.62;rgh=.3;cc=1.;ccr=.03;dB=rwFlake(p,n,pix,900.,.24);dC=orange;
 }else if(id==${S.marble}){
  vec3 mp=p*(.9/Sc);
  float n1=rwFbm(mp*1.3,5),n2=rwFbm(mp*3.1+vec3(13.),4);
  float v=abs(sin((mp.x*.8+mp.y*1.9+mp.z*.6)*2.6+n1*7.));
  float vein=1.-smoothstep(0.,.05+fwidth(v)*1.2,v);
  float vt=abs(n2),fine=1.-smoothstep(0.,.02+fwidth(vt),vt);
  col=mix(c1,c1*.82,smoothstep(.0,.6,n1*.5+.5));
  col=mix(col,c2,max(vein*.85,fine*.45));
  met=0.;rgh=.12;cc=1.;ccr=.02;
 }else if(id==${S.glitch}){
  float T0=floor(t*3.),burst=step(.7,rwH3(vec3(T0,1.,7.)).x);
  float row=floor(uv.y*30./Sc)+floor(an.y*1.5)*311.;
  vec3 hr=rwH3(vec3(row,T0,11.));
  float rowOn=step(.72-burst*.2,hr.x);
  float z=uv.x+hr.y*3.;
  vec3 hs=rwH3(vec3(floor(z*4./Sc),row,T0));
  float m1=rowOn*step(.55,hs.x);
  float m2=rowOn*step(.55,rwH3(vec3(floor((z+.035+.05*burst)*4./Sc),row,T0)).x);
  float hot=m1*step(.85,hs.y);
  vec3 pc=floor(p*70./Sc);float pv=rwH3(pc).x;
  float blk=step(.985,rwH3(floor(p*14./Sc)+vec3(T0*.0,0.,3.)).x);
  col=RWL(.07,.075,.085)*(.75+.5*pv);
  col=mix(col,c1*.8,blk);
  col=mix(col,c1,m1);col=mix(col,c2,m2*(1.-m1));col=mix(col,vec3(.85),hot);
  col*=.86+.14*sin(uv.y*1100./Sc)*rwFade(pix,.004);
  met=.25;rgh=.32;cc=1.;ccr=.03;
 }else if(id==${S.forged}||id==${S['forged-premium']}||id==${S['forged-gold']}){
  vec3 fid;float edge,st,fd;
  float cell=id==${S['forged-premium']}?.045*Sc:.03*Sc;
  rwForged(p,n,H,pix,cell,col,dB,fid,edge,st,fd);
  met=.25;rgh=.34;cc=1.;ccr=.02;dC=orange*.6;
  vec3 h=rwH3(fid+vec3(53.));
  if(id==${S['forged-premium']}){
   // tracer fibres: some flakes carry coloured metallic strands that flash with the light
   float tr=step(.82,h.x)*mix(.35,smoothstep(.5,.75,st),fd);
   float fl=rwSheen(normalize(rwTan(h*2.-1.+vec3(0.,0.,1.),n)),H,3.);
   col=mix(col,c1*(.12+.8*fl),tr*.85);
   met=mix(met,1.,tr);rgh=mix(rgh,.28,tr);
  }else if(id==${S['forged-gold']}){
   // torn gold-leaf flakes: jagged outline, crinkled foil normal
   vec3 gp=p/(.035*Sc);
   gp+=.7*vec3(rwNoise(gp*.6),rwNoise(gp*.6+vec3(3.)),rwNoise(gp*.6+vec3(6.)));
   vec3 ci3;float g1,g2;rwVoro(gp*vec3(1.,1.,.6),g1,g2,ci3);
   vec3 hg=rwH3(ci3+vec3(77.));
   float jag=rwNoise(gp*4.)*.16+rwNoise(gp*11.)*.07;
   float leaf=step(.86,hg.x)*(1.-smoothstep(.36,.38+fwidth(g1)*1.5,g1+jag));
   vec4 cr=rwFbmD(p*(260./Sc),2);
   float lit=.65+.5*abs(dot(normalize(n-rwTan(cr.yzw,n)*.4),H));
   col=mix(col,RWL(1.,.79,.4)*lit*(.85+.25*hg.y),leaf);met=mix(met,1.,leaf);rgh=mix(rgh,.24,leaf);
   dB=mix(dB,-rwTan(cr.yzw,n)*.3*rwFade(pix,.003),leaf);
  }
 }else if(id==${S.carbon}){
  float cs=.009*Sc;vec2 g=uv/cs,ci=floor(g),f=fract(g);
  float k=mod(ci.x+ci.y,4.);bool wp=k<2.;
  float ac=wp?f.x:f.y,al=wp?(k+f.y)*.5:(k-2.+f.x)*.5;
  vec3 fib=wp?ev:eu,acr=wp?eu:ev;
  float c=ac*2.-1.;
  float pinch=(1.-smoothstep(0.,.14,al))-(1.-smoothstep(0.,.14,1.-al));
  float gap=smoothstep(0.,.07,ac)*smoothstep(0.,.07,1.-ac)*smoothstep(0.,.04,al)*smoothstep(0.,.04,1.-al);
  float fibs=.5+.5*sin(ac*3.14159*12.);
  float shA=rwSheen(fib,H,4.),shU=rwSheen(eu,H,4.),shV=rwSheen(ev,H,4.);
  vec3 tow=RWL(.07,.07,.075)*(wp?1.35:.75)+RWL(.36,.37,.4)*shA*(.7+.3*fibs);
  tow*=mix(.2,1.,gap);
  vec3 avg=RWL(.07,.07,.075)+RWL(.36,.37,.4)*(shU+shV)*.38;
  float fade=smoothstep(.25,.85,pix/cs);
  col=mix(tow,avg,fade);
  met=.25;rgh=.32;cc=1.;ccr=.018;
  dB=rwTan(acr*c*.22-fib*pinch*.3,n)*(1.-fade);dC=orange*.5;
 }else if(id==${S['legend-shift']}){
  float f=1.-ndv;
  float x=clamp(f*1.25+.07*rwNoise(p*1.4)+.08*yN,0.,1.)*4.;
  vec3 s0=vec3(.01,.36,.2),s1=vec3(.0,.2,.5),s2=vec3(.22,.04,.48),s3=vec3(.55,.06,.2),s4=vec3(.7,.33,.06);
  col=x<1.?mix(s0,s1,x):x<2.?mix(s1,s2,x-1.):x<3.?mix(s2,s3,x-2.):mix(s3,s4,x-3.);
  met=.85;rgh=.24;cc=1.;ccr=.02;dB=rwFlake(p,n,pix,950.,.3);dC=orange;
 }else if(id==${S['liquid-gold']}||id==${S['liquid-mercury']}){
  bool gd=id==${S['liquid-gold']};
  vec3 lp=p*(gd?.85:1.2)/Sc;float sp=gd?.05:.16;
  vec3 dr=vec3(0.,-t*sp*.35,t*sp);
  vec4 a=rwFbmD(lp+dr,2);
  vec4 b=rwNoiseD(lp*3.1-dr*1.7+vec3(a.x*1.3));
  float h=a.x+.25*b.x;
  vec3 g=a.yzw*.9+b.yzw*.22;
  if(!gd){float ph=p.z*rwFlip*3.2/Sc-t*1.1+a.x*2.5;g+=vec3(0.,0.,cos(ph)*.55);h+=sin(ph)*.12;}
  dB=-rwTan(g,n)*(gd?.11:.13);
  col=gd?mix(RWL(.9,.66,.3),RWL(1.,.83,.5),smoothstep(-.35,.35,h)):RWL(.93,.94,.96);
  met=1.;rgh=gd?.08:.035;cc=0.;ccr=.03;
 }else if(id==${S['black-diamond']}){
  float f1,f2;vec3 ci;rwVoro(p*(32./Sc),f1,f2,ci);
  vec3 h=rwH3(ci+vec3(7.));
  float gs=420./Sc,gf=rwFade(pix,1./gs);
  vec3 gh=rwH3(floor(p*gs)+vec3(1.));
  dB=rwTan((h*2.-1.)*.2+(gh*2.-1.)*.75*gf*step(.86,gh.x),n);
  col=RWL(.045,.045,.055)+RWL(.13,.13,.15)*h.y*h.y;
  met=.85;rgh=mix(.14,.07,step(.86,gh.x));cc=1.;ccr=.015;
 }else if(id==${S.aurora}){
  vec3 ap=p/Sc;float tt=t*.05;
  float w1=rwFbm(vec3(ap.z*.55+tt,ap.x*.35,tt*.6),3);
  float top=smoothstep(.45,.8,an.y);
  float band=(mix(yN,.35+abs(q.x)*1.3,top)+w1*.5)*2.6+rwNoise(vec3(ap.z*1.1-tt*1.4,ap.x*.6,3.))*.6;
  float fr=fract(band);
  float rib=smoothstep(0.,.22,fr)*(1.-smoothstep(.3,.62,fr));
  rib*=.6+.6*rwNoise(vec3(ap.z*7.+tt*3.,ap.x*7.,band*1.5));
  rib=clamp(rib,0.,1.);
  float x=fract(floor(band)*.31+fr*.35+(1.-ndv)*.7+tt*.5)*4.;
  vec3 a0=vec3(.08,.9,.45),a1=vec3(.03,.6,.85),a2=vec3(.45,.2,.95),a3=vec3(.9,.25,.6);
  vec3 film=x<1.?mix(a0,a1,x):x<2.?mix(a1,a2,x-1.):x<3.?mix(a2,a3,x-2.):mix(a3,a0,x-3.);
  col=mix(RWL(.03,.045,.1),film,rib*.9);
  met=mix(.6,.95,clamp(rib,0.,1.));rgh=.2;cc=1.;ccr=.02;dB=rwFlake(p,n,pix,700.,.12);
 }else if(id==${S.galaxy}){
  vec3 gp=p*(.75/Sc)+vec3(t*.012,t*.004,-t*.008);
  float n1=rwFbm(gp*1.1,5),n2=rwFbm(gp*2.2+vec3(7.3),4),n3=rwFbm(gp*1.6+vec3(13.1),3);
  vec3 c=RWL(.025,.03,.1);
  c=mix(c,RWL(.32,.1,.62),smoothstep(-.1,.4,n1));
  c=mix(c,RWL(1.,.42,.7),smoothstep(-.05,.35,n2)*smoothstep(0.,.4,n1));
  c=mix(c,RWL(.15,.55,.9),smoothstep(.05,.45,n3)*(1.-smoothstep(.0,.3,n1))*.85);
  c=mix(c,RWL(1.,.85,.7),smoothstep(.3,.55,n1+n2*.5)*.5);
  c*=1.-.6*smoothstep(.1,.45,rwFbm(gp*3.4+vec3(2.),3));
  col=c;met=.3;rgh=.22;cc=1.;ccr=.02;
  for(int L=0;L<2;L++){
   float big=float(L),cs=mix(.02,.07,big)*Sc;
   vec3 ci=floor(p/cs),h=rwH3(ci+vec3(big*17.));
   vec3 dv=p/cs-(ci+.25+.5*h);dv-=n*dot(dv,n);
   float d=length(dv)*cs,r=mix(.0007,.0017,big)*(.5+h.z),re=max(r,pix*.7);
   float tw=.55+.45*sin(t*(1.5+3.*h.x)+h.y*40.);
   vec3 sc=mix(vec3(.7,.82,1.),vec3(1.,.86,.66),h.x);
   em+=sc*(r*r/(re*re))*exp(-2.*d*d/(re*re))*tw*mix(4.,10.,big)*step(mix(.55,.6,big),h.z);
  }
 }else if(id==${S['molten-core']}){
  vec3 mp=p*(2.7/Sc);float tt=t*.05;
  vec3 w=vec3(rwFbm(mp*.45+vec3(0.,0.,tt),3),rwFbm(mp*.45+vec3(5.2,1.3,-tt),3),rwFbm(mp*.45+vec3(1.7,9.2,tt*.7),3));
  vec3 wp=mp+w*.9;
  float f1,f2;vec3 ci;rwVoro(wp,f1,f2,ci);
  float e1=f2-f1;
  float g1,g2;vec3 cj;rwVoro(wp*2.7+vec3(13.),g1,g2,cj);
  float e2=g2-g1;
  float flow=rwFbm(wp*2.4+vec3(0.,-t*.25,t*.15),3)*.5+.5;
  float w1=.012+.05*flow*flow,w2=.008+.025*flow;
  float a1=fwidth(e1)+1e-4,a2=fwidth(e2)+1e-4;
  float k1=1.-smoothstep(0.,w1+a1,e1),k2=(1.-smoothstep(0.,w2+a2,e2))*smoothstep(.55,.8,rwNoise(wp*1.1+vec3(7.))*.5+.5+(1.-smoothstep(0.,.3,e1))*.3);
  float crack=max(k1,k2*.85);
  float core=1.-smoothstep(0.,w1*.4+a1,e1);
  float halo=max(1.-smoothstep(0.,.22,e1),(1.-smoothstep(0.,.12,e2))*.4);
  vec3 h=rwH3(ci);vec4 cn=rwFbmD(mp*7.,3);
  vec3 crust=RWL(.09,.075,.07)*(.55+.5*h.x)*(.75+.5*cn.x);
  crust=mix(crust,RWL(.22,.05,.02),halo*flow*.35);
  float heat=clamp(crack*(.2+.9*flow*flow)+core*.45,0.,1.4);
  vec3 lava=rwLava(heat);
  col=mix(crust,lava*.45,crack);met=0.;rgh=mix(.62,.4,crack);cc=mix(.35,0.,crack);ccr=.28;
  dB=-rwTan(cn.yzw,n)*.3*(1.-crack);
  float pulse=.85+.15*sin(t*1.7+h.y*6.28);
  em=lava*heat*heat*3.2*pulse+vec3(.5,.05,0.)*halo*halo*.25*flow;
 }else if(id==${S['electric-storm']}){
  vec3 ep=p*(1.1/Sc);
  float cl=rwFbm(ep*1.4+vec3(t*.02,0.,t*.03),4);
  col=mix(RWL(.06,.08,.12),RWL(.2,.24,.32),smoothstep(-.3,.5,cl));met=.6;rgh=.3;cc=1.;ccr=.03;
  float ts=floor(t*6.);
  for(int L=0;L<2;L++){
   float fl=float(L);vec3 hs=rwH3(vec3(ts,fl,5.));
   vec3 wq=ep*2.+hs*40.+vec3(0.,0.,t*.4);
   wq+=.3*vec3(rwNoise(wq*3.1),rwNoise(wq*3.1+vec3(4.)),rwNoise(wq*3.1+vec3(8.)));
   float r1=abs(rwNoise(wq)),r2=abs(rwNoise(wq*2.6+vec3(11.)));
   float r=min(r1,r2+smoothstep(0.,.2,r1)*.6);
   float mask=smoothstep(-.12,.3,rwNoise(ep*.7+hs.yzx*20.));
   float flick=mix(.3,1.,step(.35,hs.z))*(.65+.35*sin(t*47.+fl*3.));
   float w=.016+fwidth(r);
   float core=1.-smoothstep(0.,w,r),glow=exp(-r*16.);
   em+=(vec3(.75,.85,1.)*core*6.+vec3(.15,.4,1.)*glow*.7)*mask*flick;
   col=mix(col,vec3(.6,.75,1.),core*mask*flick*.5);
  }
 }else if(id==${S['dark-matter']}){
  vec3 dp=p/Sc;float tt=t*.07;
  vec3 w1=vec3(rwFbm(dp+vec3(tt,0.,0.),3),rwFbm(dp+vec3(3.1,tt*.7,1.7),3),rwFbm(dp+vec3(7.3,2.2,-tt),3));
  vec2 w2=vec2(rwFbm(dp*1.6+w1*2.+vec3(0.,tt*.6,0.),2),rwFbm(dp*1.6+w1*2.+vec3(4.4,1.1,tt*.5),2));
  float f=rwFbm(dp*1.3+vec3(w2*2.2,0.)+w1,3);
  float af=abs(f),fil=1.-smoothstep(0.,.005+fwidth(f)*1.2,af);float halo=exp(-af*70.);
  float sw=smoothstep(.15,.7,length(w2)*1.6);
  vec3 c=mix(RWL(.014,.008,.024),RWL(.2,.05,.4),sw*sw);
  col=mix(c,RWL(.6,.35,1.),fil*.6);met=.5;rgh=.16;cc=1.;ccr=.02;
  float pulse=.7+.3*sin(t*1.3+w1.x*9.);
  em=(RWL(.75,.45,1.)*fil*2.2+RWL(.45,.12,.85)*halo*.22)*pulse+RWL(.35,.08,.7)*sw*sw*.07*(.8+.2*sin(t*.9+w1.y*7.));
 }else if(id==${S['prestige-obsidian']}){
  vec3 o=p/Sc;
  float b=rwFbm(o*vec3(.6,2.4,.6)+vec3(0.,0.,t*.01),3);
  float f=1.-ndv;
  float x=fract(b*2.2+f*1.6+q.z*.6+t*.015)*3.;
  vec3 o0=vec3(.38,.1,.7),o1=vec3(.04,.5,.55),o2=vec3(.8,.55,.12);
  vec3 film=x<1.?mix(o0,o1,x):x<2.?mix(o1,o2,x-1.):mix(o2,o0,x-2.);
  vec3 c=RWL(.022,.022,.028)+film*(pow(f,2.2)*.2+.008);
  vec3 vp=o*2.+.3*vec3(rwNoise(o*5.),rwNoise(o*5.+vec3(3.)),0.);
  float v1=abs(rwNoise(vp)),v2=abs(rwNoise(vp*2.7+vec3(9.)));
  float vein=(1.-smoothstep(0.,.014+fwidth(v1)*.8,v1))*smoothstep(-.08,.22,rwNoise(o*1.3+vec3(21.)));
  float vein2=(1.-smoothstep(0.,.008+fwidth(v2)*.8,v2))*smoothstep(.2,.45,rwNoise(o*2.1+vec3(5.)))*.8;
  float gv=max(vein,vein2);
  col=mix(c,RWL(1.,.82,.45),gv);met=mix(.45,1.,gv);rgh=mix(.04,.18,gv);cc=1.;ccr=.012;
 }
}
`
// main() pieces
const FRAG_COLOR=`
vec3 rwCol=diffuseColor.rgb;float rwMet=0.,rwRgh=.5,rwCC=1.,rwCCR=.03,rwOn=0.;
vec3 rwDB=vec3(0.),rwDC=vec3(0.),rwEm=vec3(0.);
if(rwId>0){
 rwOn=1.;
 vec3 rwN=normalize(rwObjN+vec3(0.,1e-5,0.));
 vec3 rwV=normalize((rwCarInv*vec4(cameraPosition,1.)).xyz-rwObj);
 float rwPix=length(fwidth(rwObj));
 rwEval(rwObj,rwN,rwV,clamp(abs(dot(rwN,rwV)),0.,1.),rwPix,rwCol,rwMet,rwRgh,rwCC,rwCCR,rwDB,rwDC,rwEm);
 diffuseColor.rgb=clamp(rwCol,0.,1.);
}
`
const FRAG_ROUGH=`
if(rwOn>.5)roughnessFactor=clamp(rwRgh,0.,1.);`
const FRAG_METAL=`
if(rwOn>.5)metalnessFactor=clamp(rwMet,0.,1.);`
const FRAG_NORMAL=`
if(rwOn>.5)normal=normalize(normal+faceDirection*(mat3(viewMatrix)*(rwCarRot*rwDB)));`
const FRAG_CC_NORMAL=`
#ifdef USE_CLEARCOAT
if(rwOn>.5)clearcoatNormal=normalize(clearcoatNormal+faceDirection*(mat3(viewMatrix)*(rwCarRot*rwDC)));
#endif`
const FRAG_EMIT=`
if(rwOn>.5)totalEmissiveRadiance+=max(rwEm,vec3(0.));`
const FRAG_LIGHTS=`
if(rwOn>.5){
#ifdef USE_CLEARCOAT
 material.clearcoat=clamp(rwCC,0.,1.);
 material.clearcoatRoughness=min(max(rwCCR,.0525)+geometryRoughness,1.);
#endif
#ifdef USE_SHEEN
 material.sheenColor=vec3(0.);
#endif
#ifdef USE_IRIDESCENCE
 material.iridescence=0.;
#endif
}`

const inject=(src,token,code,before=false)=>{
 if(!src.includes(token)){console.warn('wraps.js: shader chunk missing',token);return src}
 return src.replace(token,before?code+'\n'+token:token+'\n'+code)
}

// ------------------------------------------------------------------ runtime
const time={value:0}
const registry=new WeakMap()   // material -> car root (sprung body group)
const autoRoot=new WeakMap()   // mesh -> top ancestor below the scene (fallback)
const scanned=new WeakMap()    // root -> {gen, mats}
let generation=0
const _m=new T.Matrix4()

function sync(mat,root){
 const u=mat.userData.rw;if(!u||!root)return
 u.rwCarInv.value.copy(root.matrixWorld).invert()
 _m.extractRotation(root.matrixWorld);u.rwCarRot.value.setFromMatrix4(_m)
}
function topOf(o){
 let r=autoRoot.get(o);if(r)return r
 r=o;while(r.parent&&!r.parent.isScene)r=r.parent
 autoRoot.set(o,r);return r
}
// Body-space bounds of every mesh painted with this material (normalises the patterns).
function measure(mat,root){
 const u=mat.userData.rw;if(!u||mat.userData.rwFixedSize)return
 root.updateWorldMatrix(true,true)
 const inv=root.matrixWorld.clone().invert(),box=new T.Box3(),b=new T.Box3(),m=new T.Matrix4()
 root.traverse(o=>{
  if(!o.isMesh||!o.geometry)return
  const ms=Array.isArray(o.material)?o.material:[o.material]
  if(!ms.includes(mat))return
  if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
  b.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv,o.matrixWorld));box.union(b)
 })
 if(box.isEmpty())return
 box.getSize(u.rwSize.value).max(new T.Vector3(.2,.2,.2));box.getCenter(u.rwCenter.value)
 mat.userData.rwMeasured=root
}
function register(mat,root){
 if(registry.get(mat)!==root){registry.set(mat,root);mat.userData.rwMeasured=null}
 if(mat.userData.rwMeasured!==root)measure(mat,root)
 sync(mat,root)
}

// Installs the shader hook once (one recompile). Call at load time to avoid a hitch later.
export function installWraps(material){
 if(!material)return null
 if(material.userData.rw)return material.userData.rw
 const u=material.userData.rw={
  rwId:{value:0},rwTime:time,rwColor:{value:new T.Color(1,1,1)},rwColor2:{value:new T.Color(0,0,0)},
  rwScale:{value:1},rwSplit:{value:.52},rwFlip:{value:1},
  rwSize:{value:new T.Vector3(1.9,1.3,4.6)},rwCenter:{value:new T.Vector3(0,.65,0)},
  rwCarInv:{value:new T.Matrix4()},rwCarRot:{value:new T.Matrix3()}
 }
 addHook(material,'rw-wrap',sh=>{
  Object.assign(sh.uniforms,u)
  let v=sh.vertexShader,f=sh.fragmentShader
  v=inject(v,'#include <common>',VERT_PARS)
  v=inject(v,'#include <begin_vertex>',VERT_MAIN)
  f=inject(f,'#include <common>',FRAG_PARS)
  // Before color_fragment: decals other hooks append after the chunk stay on top of the wrap.
  f=inject(f,'#include <color_fragment>',FRAG_COLOR,true)
  f=inject(f,'#include <roughnessmap_fragment>',FRAG_ROUGH)
  f=inject(f,'#include <metalnessmap_fragment>',FRAG_METAL)
  f=inject(f,'#include <normal_fragment_maps>',FRAG_NORMAL)
  f=inject(f,'#include <clearcoat_normal_fragment_maps>',FRAG_CC_NORMAL)
  f=inject(f,'#include <emissivemap_fragment>',FRAG_EMIT)
  f=inject(f,'#include <lights_physical_fragment>',FRAG_LIGHTS)
  sh.vertexShader=v;sh.fragmentShader=f
 })
 // Lock the pattern to the car at draw time (matrices are current here, so no frame lag).
 const prev=material.onBeforeRender
 material.onBeforeRender=function(renderer,scene,camera,geometry,object,group){
  prev.call(this,renderer,scene,camera,geometry,object,group)
  if(u.rwId.value)sync(material,registry.get(material)||topOf(object))
 }
 generation++
 return u
}

// id: a WRAP_LIST id, or null/'none'. opts: {color, color2, scale, size:[L,W,H], center:[x,y,z],
// split (two-tone beltline, 0..1 of body height), flip (-1 if the car's nose points to +z), root}
export function applyWrap(material,id,opts={}){
 if(!material)return
 const def=id&&id!=='none'?WRAPS_BY_ID[id]:null
 if(id&&id!=='none'&&!def)console.warn('wraps.js: unknown wrap',id)
 const u=installWraps(material),ud=material.userData
 u.rwId.value=def?def.sid:0
 if(def){
  u.rwColor.value.set(opts.color||def.color||'#ffffff')
  u.rwColor2.value.set(opts.color2||def.color2||'#101010')
  u.rwScale.value=Math.max(.05,+opts.scale||1)
  u.rwSplit.value=opts.split??.52
  u.rwFlip.value=opts.flip===-1?-1:1
 }
 if(opts.size){
  const [L,Wd,H]=opts.size;u.rwSize.value.set(Wd,H,L);u.rwCenter.value.set(0,H/2,0);ud.rwFixedSize=true
 }
 if(opts.center)u.rwCenter.value.fromArray(opts.center)
 if(opts.root)register(material,opts.root)
 // The wrap covers the paint: hide paint.js's metallic flake unless the wrap wants it.
 const fl=ud.flake?.uFlake
 if(fl){ud.rwFlake0??=fl.value;fl.value=def?ud.rwFlake0*(def.flake??0):ud.rwFlake0}
 // Wraps bring their own clear layer: the material needs the clearcoat path compiled in.
 if(material.isMeshPhysicalMaterial){
  if(def&&material.clearcoat===0){ud.rwCC0=0;material.clearcoat=1}
  else if(!def&&ud.rwCC0===0&&material.clearcoat===1){material.clearcoat=0;ud.rwCC0=undefined}
 }
 ud.rwWrap=def?{id:def.id,color:opts.color||def.color||null,color2:opts.color2||def.color2||null,scale:u.rwScale.value}:null
}

// Per frame. carRoot: the group the paint should be locked to — pass the sprung body
// (car.body from cars.js) so roll and pitch don't make patterns swim; the root works too.
export function updateWraps(t,carRoot){
 time.value=((+t||0)%3600+3600)%3600   // wrapped to keep float precision; one jump per hour
 if(!carRoot)return
 let s=scanned.get(carRoot)
 if(!s||s.gen!==generation){
  s={gen:generation,mats:new Set()}
  carRoot.traverse(o=>{
   if(!o.isMesh)return
   for(const m of Array.isArray(o.material)?o.material:[o.material])if(m?.userData?.rw)s.mats.add(m)
  })
  scanned.set(carRoot,s)
  for(const m of s.mats)register(m,carRoot)
 }
 for(const m of s.mats)sync(m,carRoot)
}

// Forget a car (e.g. when its model is disposed).
export function releaseWraps(carRoot){
 const s=scanned.get(carRoot)
 if(s)for(const m of s.mats)if(registry.get(m)===carRoot)registry.delete(m)
 scanned.delete(carRoot)
}

// ------------------------------------------------------------------ menu swatches
export function wrapPreviewCSS(id,opts={}){
 const w=WRAPS_BY_ID[id]
 if(!w)return 'linear-gradient(135deg,#3a3d42,#1d1f23)'
 const a=opts.color||w.color||'#888',b=opts.color2||w.color2||'#111'
 const gloss='linear-gradient(160deg,rgba(255,255,255,.55) 0%,rgba(255,255,255,.08) 28%,rgba(255,255,255,0) 45%,rgba(0,0,0,.25) 100%)'
 const css={
  gloss:`${gloss},${a}`,
  matte:`linear-gradient(160deg,rgba(255,255,255,.08),rgba(0,0,0,.18)),${a}`,
  satin:`linear-gradient(160deg,rgba(255,255,255,.28) 0%,rgba(255,255,255,.04) 40%,rgba(0,0,0,.25) 100%),${a}`,
  'two-tone':`${gloss},linear-gradient(180deg,${b} 0 44%,#d9a945 44% 47%,${a} 47% 100%)`,
  'camo-woodland':'radial-gradient(ellipse 30% 22% at 25% 30%,#1a1a15 60%,transparent 62%),radial-gradient(ellipse 34% 26% at 70% 65%,#5e4129 60%,transparent 62%),radial-gradient(ellipse 40% 30% at 35% 75%,#475834 60%,transparent 62%),radial-gradient(ellipse 30% 24% at 78% 22%,#475834 60%,transparent 62%),#8f8160',
  'camo-urban':'conic-gradient(from 90deg at 25% 25%,#4b5056 25%,transparent 0) 0 0/24px 24px,conic-gradient(from 0deg at 50% 50%,#2a2d31 25%,transparent 0) 6px 12px/36px 30px,conic-gradient(from 180deg at 40% 60%,#878c91 25%,transparent 0) 0 0/18px 18px,#bfc2c4',
  'camo-arctic':'linear-gradient(115deg,transparent 30%,#7f8ea0 30% 42%,transparent 42%),linear-gradient(35deg,transparent 55%,#c2ccd6 55% 70%,transparent 70%),linear-gradient(160deg,transparent 15%,#3d444d 15% 22%,transparent 22% 75%,#c2ccd6 75% 88%,transparent 88%),#eef1f3',
  checker:`${gloss},conic-gradient(${b} 25%,${a} 0 50%,${b} 0 75%,${a} 0) 0 0/16px 16px`,
  gradient:`${gloss},linear-gradient(110deg,${a},${b})`,
  livery:`${gloss},linear-gradient(90deg,transparent 30%,#111 30% 32%,${b} 32% 46%,transparent 46% 54%,${b} 54% 68%,#111 68% 70%,transparent 70%),${a}`,
  'brushed-alu':'repeating-linear-gradient(0deg,rgba(255,255,255,.12) 0 1px,rgba(0,0,0,.06) 1px 2px,rgba(255,255,255,.05) 2px 4px),linear-gradient(160deg,#f2f4f5,#9ea3a8 45%,#e4e7e9 70%,#8b9096)',
  hex:`${gloss},radial-gradient(circle at 50% 50%,${a} 55%,${b} 58%) 0 0/14px 12px,${b}`,
  'brushed-ti':'repeating-linear-gradient(0deg,rgba(255,255,255,.1) 0 1px,rgba(0,0,0,.08) 1px 2px,rgba(255,255,255,.04) 2px 4px),linear-gradient(160deg,#b9b2aa,#5d5852 45%,#a29b93 70%,#4e4a45)',
  chrome:'linear-gradient(175deg,#ffffff 0%,#c9ced4 30%,#3b4047 48%,#f5f7fa 52%,#8d939b 75%,#ffffff 100%)',
  'colour-shift':`${gloss},linear-gradient(120deg,${a} 15%,${b} 85%)`,
  marble:`linear-gradient(125deg,transparent 40%,${b}aa 41%,transparent 43%),linear-gradient(35deg,transparent 60%,${b}77 61%,transparent 62%),linear-gradient(160deg,${a},#cfcdc6)`,
  glitch:`linear-gradient(180deg,transparent 30%,${a} 30% 36%,transparent 36% 58%,${b} 58% 62%,transparent 62%),repeating-linear-gradient(0deg,rgba(255,255,255,.05) 0 1px,transparent 1px 3px),#121317`,
  'black-chrome':'linear-gradient(175deg,#8a9099 0%,#2a2d32 30%,#050506 48%,#6c727b 52%,#1b1d21 75%,#7d838c 100%)',
  forged:'radial-gradient(ellipse 28% 18% at 30% 30%,#55595e 40%,transparent 60%),radial-gradient(ellipse 22% 30% at 70% 60%,#3d4045 40%,transparent 62%),radial-gradient(ellipse 30% 16% at 40% 80%,#6b7075 30%,transparent 60%),#121315',
  carbon:'conic-gradient(from 45deg,#2c2e31 25%,#0c0d0e 0 50%,#2c2e31 0 75%,#0c0d0e 0) 0 0/10px 10px,#111',
  'gold-chrome':'linear-gradient(175deg,#fff3c4 0%,#e2b54f 30%,#6b4a10 48%,#fff0b5 52%,#b98a2c 75%,#fff6d0 100%)',
  'rose-gold':'linear-gradient(175deg,#ffe6dc 0%,#e7a593 30%,#7a4637 48%,#ffe1d6 52%,#c98471 75%,#fff0ea 100%)',
  'forged-premium':`radial-gradient(ellipse 26% 16% at 35% 35%,${a} 35%,transparent 60%),radial-gradient(ellipse 30% 22% at 70% 65%,#4a4e53 40%,transparent 62%),radial-gradient(ellipse 24% 18% at 25% 75%,#656a70 30%,transparent 60%),#0f1012`,
  'legend-shift':'linear-gradient(120deg,#0f8f5f,#0aa3b5 25%,#3b3fd6 50%,#a12cc8 70%,#d9813a 100%)',
  'forged-gold':'radial-gradient(circle at 30% 35%,#f5cf6a 0 7%,transparent 9%),radial-gradient(circle at 72% 68%,#e8b84b 0 6%,transparent 8%),radial-gradient(ellipse 28% 18% at 60% 30%,#4a4e53 40%,transparent 62%),radial-gradient(ellipse 22% 26% at 30% 70%,#3a3d41 40%,transparent 62%),#101113',
  'liquid-gold':'radial-gradient(ellipse 60% 30% at 30% 30%,#fff4c2,transparent 60%),radial-gradient(ellipse 50% 40% at 75% 75%,#8a5a12,transparent 70%),linear-gradient(140deg,#f6d27a,#c08a2a 50%,#ffe9a8)',
  'liquid-mercury':'radial-gradient(ellipse 60% 30% at 30% 30%,#ffffff,transparent 60%),radial-gradient(ellipse 50% 40% at 75% 70%,#3b4048,transparent 70%),linear-gradient(140deg,#e9ecf0,#8e949c 50%,#f7f9fb)',
  'black-diamond':'radial-gradient(circle at 25% 30%,#fff 0 1px,transparent 2px),radial-gradient(circle at 70% 60%,#dfe6ff 0 1px,transparent 2px),radial-gradient(circle at 55% 20%,#fff 0 1px,transparent 2px),conic-gradient(from 20deg at 40% 55%,#16171b,#3a3c44,#0b0b0e,#2b2d33,#0e0e11,#16171b)',
  aurora:'linear-gradient(170deg,transparent 30%,rgba(60,255,170,.75) 42%,transparent 55%),linear-gradient(190deg,transparent 45%,rgba(150,90,255,.7) 60%,transparent 72%),linear-gradient(180deg,#071026,#0a1a33)',
  galaxy:'radial-gradient(circle at 20% 30%,#fff 0 1px,transparent 2px),radial-gradient(circle at 75% 20%,#fff 0 1px,transparent 2px),radial-gradient(circle at 60% 75%,#cfe0ff 0 1px,transparent 2px),radial-gradient(ellipse 50% 35% at 60% 55%,rgba(235,90,180,.75),transparent 70%),radial-gradient(ellipse 60% 45% at 35% 40%,rgba(110,50,200,.8),transparent 70%),#0a0c22',
  'molten-core':'radial-gradient(ellipse 30% 4% at 40% 40%,#ffd25a,#ff6a00 50%,transparent 70%),linear-gradient(60deg,transparent 46%,#ff7a12 48%,#ffd36b 50%,#ff7a12 52%,transparent 54%),linear-gradient(150deg,transparent 60%,#ff5a00 62%,#ffb340 63%,transparent 65%),#1d1817',
  'electric-storm':'linear-gradient(65deg,transparent 47%,#e8f2ff 49%,#7fb4ff 50%,transparent 53%),linear-gradient(115deg,transparent 60%,#bcd8ff 61%,transparent 63%),radial-gradient(ellipse at 50% 50%,#33415a,#141a24)',
  'dark-matter':'radial-gradient(ellipse 40% 20% at 50% 50%,rgba(190,120,255,.75),transparent 70%),conic-gradient(from 30deg at 50% 50%,#05030a,#2a0b4d,#06030c,#3b1170,#05030a)',
  'prestige-obsidian':'linear-gradient(120deg,transparent 35%,rgba(255,120,210,.25) 45%,rgba(120,255,210,.25) 55%,transparent 65%),linear-gradient(60deg,transparent 48%,#f0c463 49%,transparent 50.5%),linear-gradient(160deg,#16161a,#050506)'
 }
 return css[id]||a
}
