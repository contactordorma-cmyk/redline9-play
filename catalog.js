// Redline Nine catalogue: rarities, prices, performance parts with real physics
// effects and compatibility rules, stance and suspension, vehicle-specific body
// kits, lighting and cosmetic services. Prices are in Redline Tokens (RT),
// earned only by driving. No module here touches audio: exhaust choices only
// set the existing exhaust gain, pop and burble parameters that the engine
// recordings already respond to.
//
// This module imports nothing so profile.js and power.js can both use it.

export const RARITY=[
 {id:'common',name:'Common',color:'#a7b0ba'},
 {id:'uncommon',name:'Uncommon',color:'#4fd18b'},
 {id:'rare',name:'Rare',color:'#3d9bff'},
 {id:'epic',name:'Epic',color:'#b065ff'},
 {id:'legendary',name:'Legendary',color:'#ffb020'},
 {id:'mythic',name:'Mythic',color:'#ff3d6e'},
 {id:'prestige',name:'Prestige',color:'#e9e4d4'}
]
export const RARITY_BY=Object.fromEntries(RARITY.map((r,i)=>[r.id,{...r,rank:i}]))
export function rarityOf(price){
 return price>=400000?'prestige':price>=150000?'mythic':price>=40000?'legendary':price>=15000?'epic':price>=5000?'rare':price>=1000?'uncommon':'common'
}

// ---------- Level gates (profile level 1–100, prestige keeps everything) ----------
export const GATES={
 tuning:{level:5,name:'Performance tuning'},
 advWheels:{level:10,name:'Advanced wheels'},
 stance:{level:15,name:'Stance & air suspension'},
 proEvents:{level:20,name:'Pro events & Expert difficulty'},
 bodyKits:{level:30,name:'Body kits & widebody'},
 legendary:{level:40,name:'Legendary cosmetics'},
 mastery:{level:50,name:'Mastery challenges'},
 mythic:{level:75,name:'Mythic items'},
 prestige:{level:100,name:'Prestige'}
}
export function gateForRarity(r){return r==='legendary'?'legendary':r==='mythic'?'mythic':null}

// ---------- Cosmetic services ----------
export const SERVICE={
 colour:250,panel:250,plate:150,caliper:350,tint:400,lightTint:400,chromeDelete:500,
 stripes:600,twoTone:600,glow:1000,glowAnim:2500,interior:800,accent:900,wheelColour:350,tyreLettering:600
}
// Paint finishes. Owned per car once bought; colour changes are a 250 RT respray.
export const FINISH_LIST=[
 {id:'gloss',name:'Gloss',price:0},
 {id:'metallic',name:'Metallic',price:750},
 {id:'satin',name:'Satin',price:900},
 {id:'matte',name:'Matte',price:900},
 {id:'pearl',name:'Pearlescent',price:2000},
 {id:'brushed',name:'Brushed metal',price:3000},
 {id:'chrome',name:'Chrome',price:3500},
 {id:'shift',name:'Colour-shift',price:5000},
 {id:'gold',name:'Gold chrome',price:6000},
 {id:'rosegold',name:'Rose-gold chrome',price:6000},
 {id:'carbon',name:'Carbon fibre wrap',price:7500}
].map(f=>({...f,rarity:rarityOf(f.price)}))
export const FINISH_BY=Object.fromEntries(FINISH_LIST.map(f=>[f.id,f]))

// Body panels that can be painted individually (object-space zones in mods.js).
export const PANELS=[
 {id:'hood',name:'Hood'},{id:'roof',name:'Roof'},{id:'trunk',name:'Trunk / engine lid'},
 {id:'mirrors',name:'Mirror caps'},{id:'front',name:'Front bumper'},{id:'rear',name:'Rear bumper'},
 {id:'sills',name:'Sills'},{id:'pillars',name:'Pillars'}
]

// ---------- Wheels: price bands by family (brief §7) ----------
export const WHEEL_BANDS={
 standard:[4500,7500],premium:[8000,14000],deepdish:[10000,16000],forged:[15000,25000],
 threepiece:[20000,35000],carbon:[40000,60000],prestige:[75000,95000]
}
export const WHEEL_TIER_OF={
 'multi-spoke':'standard','five-spoke':'standard','split-spoke':'premium','mesh':'premium','luxury':'premium','chrome':'premium','turbine':'premium',
 'deep-dish':'deepdish','track':'forged','forged':'forged','monoblock':'forged','three-piece':'threepiece','carbon':'carbon','prestige':'prestige'
}
// Deterministic price inside the family band from the wheel's index.
export function wheelPrice(w,i=0){
 if(typeof w.price==='number')return w.price
 const tier=WHEEL_TIER_OF[w.family]||'standard',[a,b]=WHEEL_BANDS[tier]
 if(w.id==='factory')return 0
 const t=((i*37)%11)/10
 return Math.round((a+(b-a)*t)/250)*250
}
export function wheelGate(w){const t=WHEEL_TIER_OF[w.family]||'standard';return t==='standard'?null:'advWheels'}

// ---------- Brakes ----------
export const CALIPER_STYLES=[
 {id:'factory',name:'Factory',price:0},{id:'four',name:'4-piston sport',price:1200},
 {id:'six',name:'6-piston monoblock',price:2500},{id:'ten',name:'10-piston race',price:4500}
]
export const ROTOR_STYLES=[
 {id:'plain',name:'Plain',price:0},{id:'drilled',name:'Cross-drilled',price:900},
 {id:'slotted',name:'Slotted',price:900},{id:'drillslot',name:'Drilled & slotted',price:1500},{id:'ceramic',name:'Carbon-ceramic',price:0}
]

// ---------- Performance parts ----------
// p is a structuredClone of the car spec. fi(p) tells whether it has forced induction.
const fi=p=>!!p.boost||!!p.supercharged
const NA=['rs','svj','rcf','gt','r8']
// Cars with electronic speed limiters and their natural top speed (km/h).
const VMAX={m5:305,gt:263}
const scaleTop=(p,f)=>{p.topScale=(p.topScale||1)*f}
const torque=(p,f)=>{p.nm*=f;p.hp*=f}
export const PERF={
 exhaust:{name:'Exhaust',icon:'exhaust',options:[
  {id:'factory',name:'Factory exhaust',price:0,apply:()=>{}},
  {id:'muffler',name:'Muffler delete',price:250,note:'Louder, raspier. Pops on lift.',apply:p=>{p.exhaustGain=1.14;p.exhaustTone=1;p.pops=1;p.limiterPop+=.06;torque(p,1.005)}},
  {id:'resonator',name:'Resonator delete',price:300,note:'Removes drone filtering. Slightly louder.',apply:p=>{p.exhaustGain=1.07;p.exhaustTone=1;torque(p,1.004)}},
  {id:'straight',name:'Straight pipe',price:500,note:'Loudest street option. Frequent limiter pops.',apply:p=>{p.exhaustGain=1.3;p.exhaustTone=3;p.pops=1;p.limiterPop+=.2;torque(p,1.015)}},
  {id:'catback',name:'Performance cat-back',price:1500,note:'Freer flow, deeper tone.',apply:p=>{p.exhaustGain=1.09;p.exhaustTone=1;torque(p,1.012);p.mass-=4}},
  {id:'valved',name:'Valved exhaust',price:2500,note:'Quiet when cruising, opens above 3,500 rpm under load.',apply:p=>{p.exhaustGain=1;p.valved=1.24;p.exhaustTone=2;p.pops=1;torque(p,1.015);p.mass-=3}},
  {id:'titanium',name:'Titanium exhaust',price:4500,level:'tuning',note:'Lightweight full system.',apply:p=>{p.exhaustGain=1.2;p.exhaustTone=2;p.pops=1;p.limiterPop+=.1;torque(p,1.02);p.mass-=9}},
  {id:'racing',name:'Racing exhaust',price:6000,level:'tuning',note:'Open race system. Loud, light, aggressive pops.',apply:p=>{p.exhaustGain=1.34;p.exhaustTone=3;p.pops=1;p.limiterPop+=.25;torque(p,1.025);p.mass-=14}}
 ]},
 burble:{name:'Burble tune',icon:'pop',options:[
  {id:'off',name:'Off',price:0,apply:()=>{}},
  {id:'on',name:'Burble / pop tune',price:1750,note:'Overrun pops from lower rpm and more limiter crackle.',apply:p=>{p.pops=1;p.popAt=.52;p.limiterPop=Math.min(.7,p.limiterPop+.15)}}
 ]},
 intake:{name:'Intake',icon:'intake',options:[
  {id:'stock',name:'Factory airbox',price:0,apply:()=>{}},
  {id:'cai',name:'Cold-air intake',price:750,note:'+2% torque, sharper response.',apply:p=>{torque(p,1.02);p.revRate*=1.03;p.throttleRate=(p.throttleRate||11)*1.05}},
  {id:'itb',name:'Individual throttle bodies',price:12000,level:'tuning',fits:p=>['rs','svj','r8','rcf','gt'].includes(p.key),note:'Race induction for naturally aspirated engines.',apply:p=>{torque(p,1.06);p.revRate*=1.12;p.limit+=150}}
 ]},
 tune:{name:'ECU tune',icon:'chip',options:[
  {id:'stock',name:'Factory map',price:0,apply:()=>{}},
  {id:'stage1',name:'Stage 1 tune',price:3000,level:'tuning',note:'Ignition and fuel map. Removes speed limiters.',apply:p=>{torque(p,fi(p)?1.09:1.05);if(p.boost)p.boost*=1.08;p.limit+=fi(p)?0:100;p.unlimited=1}},
  {id:'stage2',name:'Stage 2 tune',price:7500,level:'tuning',req:{intake:['cai','itb'],exhaust:['catback','valved','titanium','racing','straight','muffler']},note:'Needs an intake and a freer exhaust.',apply:p=>{torque(p,fi(p)?1.17:1.09);if(p.boost)p.boost*=1.15;p.limit+=fi(p)?100:200;p.unlimited=1}},
  {id:'stage3',name:'Stage 3 tune',price:15000,level:'tuning',req:{fuel:['race'],internals:['forged']},note:'Needs race fuel and a built engine.',apply:p=>{torque(p,fi(p)?1.28:1.14);if(p.boost)p.boost*=1.24;p.limit+=fi(p)?200:350;p.revRate*=1.05;p.unlimited=1}}
 ]},
 induction:{name:'Forced induction',icon:'turbo',options:[
  {id:'stock',name:'Factory',price:0,apply:()=>{}},
  {id:'turbo',name:'Single turbo kit',price:20000,level:'tuning',fits:p=>['rcf','gt'].includes(p.key),note:'Big top-end gain with turbo lag.',apply:p=>{p.boost=1.1;p.boostMix=.6;p.boostRate=4.2;torque(p,1.42);p.mass+=18;p.dvSound='dv'}},
  {id:'super',name:'Supercharger kit',price:25000,level:'tuning',fits:p=>['rcf','gt','r8'].includes(p.key),note:'Instant, linear torque. No lag.',apply:p=>{p.supercharged=1;torque(p,1.32);p.mass+=22}},
  {id:'twin',name:'Twin-turbo kit',price:35000,level:'tuning',fits:p=>['rcf','gt','r8','svj'].includes(p.key),note:'Largest gain. Lag below 3,500 rpm.',apply:p=>{p.boost=1.3;p.boostMix=.56;p.boostRate=4.6;torque(p,1.62);p.mass+=30;p.dvSound='dv'}},
  {id:'hybrid',name:'Hybrid turbo upgrade',price:20000,level:'tuning',fits:p=>['gtr','m5','zr1x'].includes(p.key),note:'Larger compressor wheels on the factory turbos.',apply:p=>{p.boost*=1.18;torque(p,1.12);p.boostRate*=.94}},
  {id:'bigtwin',name:'Big twin-turbo upgrade',price:35000,level:'tuning',fits:p=>['gtr','m5'].includes(p.key),note:'Full turbo swap. Huge top end, more lag.',apply:p=>{p.boost*=1.36;p.boostMix=Math.max(.5,(p.boostMix||.57)-.05);torque(p,1.26);p.boostRate*=.86;p.mass+=10}}
 ]},
 intercooler:{name:'Intercooler',icon:'cool',options:[
  {id:'stock',name:'Factory',price:0,apply:()=>{}},
  {id:'fmic',name:'Front-mount intercooler',price:4000,level:'tuning',fits:fi,note:'Holds boost in hot, repeated pulls.',apply:p=>{torque(p,1.03);if(p.boostRate)p.boostRate*=1.06}}
 ]},
 fuel:{name:'Fuel',icon:'fuel',options:[
  {id:'stock',name:'Pump fuel',price:0,apply:()=>{}},
  {id:'race',name:'Race fuel / E85',price:2000,level:'tuning',note:'+4% NA, +8% with forced induction.',apply:p=>torque(p,fi(p)?1.08:1.04)}
 ]},
 internals:{name:'Engine internals',icon:'engine',options:[
  {id:'stock',name:'Factory internals',price:0,apply:()=>{}},
  {id:'forged',name:'Built engine (forged)',price:60000,level:'tuning',note:'Forged pistons and rods. Higher rev limit.',apply:p=>{torque(p,1.1);p.limit+=fi(p)?300:600;p.revRate*=1.04}}
 ]},
 trans:{name:'Transmission',icon:'gear',options:[
  {id:'stock',name:'Factory gearbox',price:0,apply:()=>{}},
  {id:'quick',name:'Quick-shift software',price:3000,note:'Shift time −25%.',apply:p=>{p.shift*=.75}},
  {id:'seq',name:'Sequential race transmission',price:9000,level:'tuning',note:'Shift time −45%, shorter final drive.',apply:p=>{p.shift*=.55;p.final*=1.03;p.mass-=6}}
 ]},
 launch:{name:'Launch control',icon:'flag',options:[
  {id:'stock',name:'Factory',price:0,apply:()=>{}},
  {id:'lc',name:'Launch control',price:2500,note:'Optimised launch rpm; hold brake + throttle.',apply:p=>{p.launch=Math.min(p.limit*.72,p.launch*1.12)}}
 ]},
 diff:{name:'Differential',icon:'diff',options:[
  {id:'stock',name:'Factory',price:0,apply:()=>{}},
  {id:'lsd',name:'Limited-slip differential',price:6000,level:'tuning',note:'Better traction out of corners.',apply:p=>{p.grip*=p.drive==='RWD'?1.035:1.02;p.corner*=1.03}}
 ]},
 weight:{name:'Weight reduction',icon:'weight',options:[
  {id:'stock',name:'Factory',price:0,apply:()=>{}},
  {id:'w1',name:'Lightweight seats',price:4000,note:'−3.5% mass.',apply:p=>{p.mass*=.965}},
  {id:'w2',name:'Carbon panels',price:9000,level:'tuning',note:'−7% mass.',apply:p=>{p.mass*=.93}},
  {id:'w3',name:'Stripped & caged',price:18000,level:'tuning',note:'−11% mass.',apply:p=>{p.mass*=.89}}
 ]},
 tires:{name:'Tyres',icon:'tyre',options:[
  {id:'street',name:'Street',price:0,apply:()=>{}},
  {id:'sport',name:'Sport',price:5000,note:'+6% grip.',apply:p=>{p.grip*=1.06;p.corner*=1.05;p.stop*=1.03}},
  {id:'semi',name:'Semi-slick',price:11000,level:'tuning',note:'+12% grip.',apply:p=>{p.grip*=1.12;p.corner*=1.1;p.stop*=1.06}},
  {id:'slick',name:'Track slick',price:18000,level:'tuning',note:'+18% grip. Poor in rain.',apply:p=>{p.grip*=1.18;p.corner*=1.15;p.stop*=1.09}}
 ]},
 brakes:{name:'Brakes',icon:'brake',options:[
  {id:'stock',name:'Factory',price:0,apply:()=>{}},
  {id:'pads',name:'Sport pads & drilled rotors',price:2500,note:'+5% stopping power.',apply:p=>{p.stop*=1.05}},
  {id:'bbk',name:'Big brake kit',price:10000,note:'+12% stopping power.',apply:p=>{p.stop*=1.12;p.mass+=3}},
  {id:'ccb',name:'Carbon-ceramic brakes',price:18000,level:'tuning',note:'+18% stopping, −8 kg unsprung.',apply:p=>{p.stop*=1.18;p.mass-=8}}
 ]},
 suspension:{name:'Suspension',icon:'spring',options:[
  {id:'stock',name:'Factory',price:0,apply:()=>{}},
  {id:'springs',name:'Lowering springs',price:750,note:'Lower and firmer. Drops up to 35 mm.',apply:p=>{p.spring*=1.12;p.damping*=1.08;p.rollScale*=.9;p.corner*=1.015}},
  {id:'coilovers',name:'Adjustable coilovers',price:3500,note:'Height, camber and stiffness adjustable.',apply:p=>{p.spring*=1.22;p.damping*=1.18;p.rollScale*=.8;p.corner*=1.04;p.steering*=1.025}},
  {id:'air',name:'Air suspension',price:8000,level:'stance',note:'Air out when parked; ride height on demand.',apply:p=>{p.spring*=1.04;p.damping*=1.05;p.rollScale*=.92;p.corner*=1.01}},
  {id:'race',name:'Race geometry & coilovers',price:12000,level:'tuning',note:'Track alignment. Best handling.',apply:p=>{p.spring*=1.32;p.damping*=1.26;p.rollScale*=.72;p.corner*=1.07;p.steering*=1.05}}
 ]}
}
export const PERF_ORDER=['exhaust','burble','intake','tune','induction','intercooler','fuel','internals','trans','launch','diff','weight','tires','brakes','suspension']
export function perfOption(cat,id){return PERF[cat]?.options.find(o=>o.id===id)||PERF[cat]?.options[0]}
export function fits(o,spec,installed={}){
 // Intercooler needs forced induction: factory, or a kit installed in this build.
 if(o.id==='fmic')return !!spec.boost||!!spec.supercharged||['turbo','super','twin'].includes(installed.induction)
 return !o.fits||!!o.fits(spec)
}
// Missing prerequisites for an option given the installed parts.
export function missing(o,installed={}){
 const out=[]
 for(const [cat,ids] of Object.entries(o.req||{}))if(!ids.includes(installed[cat]))out.push(PERF[cat].name)
 return out
}
// Apply installed parts in a fixed order so the result is deterministic.
export function applyParts(p,installed={}){
 p.exhaustGain=1;p.exhaustTone=0;p.limiterPop??=.11;p.revRate??=5;p.throttleRate??=11;p.stockNm=p.nm;p.topScale=1
 for(const cat of ['induction','intercooler','intake','fuel','internals','tune','exhaust','burble','trans','launch','diff','weight','tires','brakes','suspension']){
  const id=installed[cat];if(!id)continue
  const o=perfOption(cat,id);if(!o||!fits(o,p,installed)||missing(o,installed).length)continue
  o.apply(p)
 }
 // Top speed follows power (cube root, drag-limited) and limiter removal.
 const base=p.unlimited&&VMAX[p.key]?VMAX[p.key]:p.top
 const power=p.nm/p.stockNm
 p.top=base*Math.cbrt(Math.max(.5,power))*(p.topScale||1)*(p.aeroTop||1)
 p.hp=Math.round(p.hp);p.nm=Math.round(p.nm)
 return p
}
// Legacy v1 upgrade stages → v2 parts (owned and installed).
export const LEGACY={
 engine:[null,['tune','stage1'],['tune','stage2'],['tune','stage3']],
 boost:[null,['intake','cai'],['fuel','race'],['intercooler','fmic']],
 exhaust:[null,['exhaust','valved'],['exhaust','straight'],['exhaust','titanium']],
 tires:[null,['tires','sport'],['tires','semi'],['tires','slick']],
 brakes:[null,['brakes','pads'],['brakes','bbk'],['brakes','ccb']],
 suspension:[null,['suspension','springs'],['suspension','coilovers'],['suspension','race']],
 weight:[null,['weight','w1'],['weight','w2'],['weight','w3']],
 trans:[null,['trans','quick'],['trans','seq'],['trans','seq']]
}

// ---------- Stance ----------
// Ranges grow with the installed suspension. RC F, M5 and Mustang get the
// widest ranges and exclusive options (brief: most extensive stance).
export const STANCE_CARS=['rcf','m5','gt']
export function stanceLimits(key,susp='stock',kit=false){
 const big=STANCE_CARS.includes(key)
 const drop={stock:15,springs:35,coilovers:60,air:big?110:85,race:55}[susp]??15
 return {
  rideF:[-drop,big?40:25],rideR:[-drop,big?40:25],             // mm, negative = lower
  camberF:kit?[big?-12:-8,2]:susp==='coilovers'||susp==='race'||susp==='air'?[-4,1]:[-1.5,.5], // degrees
  camberR:kit?[big?-14:-9,2]:susp==='coilovers'||susp==='race'||susp==='air'?[-5,1]:[-2,.5],
  trackF:kit?[-10,big?60:40]:[-5,15],trackR:kit?[-10,big?70:45]:[-5,15], // mm per side
  stiff:susp==='stock'?[1,1]:[.6,1.6],
  air:susp==='air'
 }
}
// Stance effects on handling: small and real. Lowering drops the centre of
// gravity (more cornering grip) until the car runs out of travel; moderate
// negative camber helps cornering, too much shrinks the contact patch under
// braking and launch; wider track helps a little; spring rate is the stiffness.
export function applyStance(p,s){
 if(!s)return p
 const low=Math.max(0,-((+s.rideF||0)+(+s.rideR||0))/2)
 let k=1+Math.min(low,60)*.0004-Math.max(0,low-60)*.0005
 const cam=Math.max(0,-((+s.camberF||0)+(+s.camberR||0))/2)
 k*=cam<=2.5?1+cam*.008:1+.02-(cam-2.5)*.011
 const tr=((+s.trackF||0)+(+s.trackR||0))/2
 k*=1+Math.max(-10,Math.min(40,tr))*.0003
 p.corner*=k
 if(cam>2.5){const f=1-Math.min(.12,(cam-2.5)*.01);p.grip*=f;p.stop*=f}
 const st=Math.max(.5,Math.min(2,+s.stiff||1))
 p.spring*=st;p.damping*=Math.sqrt(st);p.rollScale/=Math.sqrt(st)
 return p
}
export const STANCE_DEFAULT={rideF:0,rideR:0,camberF:0,camberR:0,trackF:0,trackR:0,stiff:1,aired:false}

// ---------- Vehicle-specific body kits ----------
// Each car lists only the parts that make sense for it, with its own names
// and dimensions; mods.js measures the body to place them on the surfaces.
const P=(slot,id,name,price,extra={})=>({slot,id,name,price,...extra})
const COMMON=[
 P('plate','plate-euro','Euro plate',150),P('plate','plate-us','US plate',150),P('plate','plate-jp','JDM plate',150),P('plate','plate-none','Plate delete',150),
 P('tips','tips-quad','Quad round tips',800),P('tips','tips-burnt','Burnt titanium tips',800),P('tips','tips-carbon','Carbon tips',800),
 P('mirrors','mirrors-carbon','Carbon mirror caps',1200),P('mirrors','mirrors-body','Body-colour mirrors',1200),
 P('grille','grille-black','Gloss-black grille',1800),P('grille','grille-mesh','Race mesh grille',1800)
]
const KIT={
 rs:[P('front','rs-lip','Weissach carbon lip',2000),P('rear','rs-diff','Race diffuser',3000),P('skirts','rs-skirts','Carbon sills',2500),
  P('hood','rs-hood','Carbon front lid',10000,{gate:'bodyKits'}),P('roof','rs-roof','Carbon roof',8000,{gate:'bodyKits'}),P('wing','rs-swan','Swan-neck GT wing',6500,{gate:'bodyKits',wing:'swan'}),
  P('fenders','rs-louvres','Louvred front fenders',3500),P('aero','rs-aero','Track aero package',15000,{gate:'bodyKits',bundle:['rs-lip','rs-diff','rs-skirts','rs-swan']})],
 svj:[P('front','svj-split','Carbon front splitter',2000),P('rear','svj-diff','Carbon diffuser',3000),P('skirts','svj-skirts','Carbon side blades',2500),
  P('hood','svj-hood','Carbon bonnet',10000,{gate:'bodyKits'}),P('wing','svj-wing','Fixed carbon wing',6500,{gate:'bodyKits',wing:'gt'}),P('vents','svj-vents','Engine cover vents',3500),
  P('widebody','svj-wide','Forged widebody',40000,{gate:'bodyKits',wide:.07}),P('aero','svj-aero','Track aero package',15000,{gate:'bodyKits',bundle:['svj-split','svj-diff','svj-skirts','svj-wing']})],
 gtr:[P('front','gtr-lip','Carbon front lip',2000),P('rear','gtr-diff','Carbon diffuser',3000),P('skirts','gtr-skirts','Side skirts',2500),
  P('spoiler','gtr-duck','Ducktail spoiler',1500),P('wing','gtr-wing','Time-attack GT wing',6500,{gate:'bodyKits',wing:'gt'}),P('hood','gtr-hood','Vented carbon hood',10000,{gate:'bodyKits',vents:true}),
  P('fenders','gtr-flares','Bolt-on fender flares',6000,{gate:'bodyKits',wide:.04}),P('widebody','gtr-wide','Time-attack widebody',30000,{gate:'bodyKits',wide:.08}),
  P('aero','gtr-aero','Time-attack aero package',15000,{gate:'bodyKits',bundle:['gtr-lip','gtr-diff','gtr-skirts','gtr-wing']})],
 m5:[P('front','m5-lip','Carbon front lip',2000),P('rear','m5-diff','Carbon diffuser',3000),P('skirts','m5-skirts','Carbon side skirts',2500),
  P('spoiler','m5-duck','Carbon duckbill',1500),P('spoiler','m5-lip','Trunk lip spoiler',1200),P('wing','m5-wing','Carbon GT wing',6500,{gate:'bodyKits',wing:'gt'}),
  P('hood','m5-hood','CS-style carbon hood',10000,{gate:'bodyKits',vents:true}),P('roof','m5-roof','Carbon roof',8000,{gate:'bodyKits'}),P('grille','m5-kidney','Black kidney grille',1800),
  P('fenders','m5-flares','Overfender flares',6000,{gate:'bodyKits',wide:.04}),P('widebody','m5-wide','Pro-touring widebody',25000,{gate:'bodyKits',wide:.075}),
  P('aero','m5-aero','Competition aero package',15000,{gate:'bodyKits',bundle:['m5-lip','m5-diff','m5-skirts','m5-duck']})],
 rcf:[P('front','rcf-split','Track splitter',2000),P('rear','rcf-diff','Carbon diffuser',3000),P('skirts','rcf-skirts','Side skirts',2500),
  P('spoiler','rcf-duck','Carbon duckbill',1500),P('wing','rcf-wing','Track Edition carbon wing',6500,{gate:'bodyKits',wing:'gt'}),P('hood','rcf-hood','Carbon hood',10000,{gate:'bodyKits',vents:true}),
  P('roof','rcf-roof','Carbon roof',8000,{gate:'bodyKits'}),P('fenders','rcf-flares','Riveted overfenders',6000,{gate:'bodyKits',wide:.05}),
  P('widebody','rcf-wide','Bolt-on widebody',20000,{gate:'bodyKits',wide:.09}),P('vents','rcf-vents','Hood vents',3500),
  P('aero','rcf-aero','Track aero package',15000,{gate:'bodyKits',bundle:['rcf-split','rcf-diff','rcf-skirts','rcf-wing']})],
 gt:[P('front','gt-split','Track splitter',2000),P('rear','gt-diff','Rear diffuser',3000),P('skirts','gt-skirts','Side skirts',2500),
  P('spoiler','gt-duck','Ducktail spoiler',1500),P('wing','gt-wing','Track wing',6500,{gate:'bodyKits',wing:'gt'}),P('hood','gt-hood','Heat-extractor hood',10000,{gate:'bodyKits',vents:true}),
  P('vents','gt-vents','Hood vents',3500),P('fenders','gt-flares','Box flares',6000,{gate:'bodyKits',wide:.05}),
  P('widebody','gt-wide','Street widebody',22000,{gate:'bodyKits',wide:.085}),P('aero','gt-aero','Track aero package',15000,{gate:'bodyKits',bundle:['gt-split','gt-diff','gt-skirts','gt-wing']})],
 zr1x:[P('front','zr-split','Carbon splitter',2000),P('rear','zr-diff','Carbon diffuser',3000),P('skirts','zr-skirts','Carbon rockers',2500),
  P('wing','zr-wing','High wing',6500,{gate:'bodyKits',wing:'gt'}),P('hood','zr-hood','Carbon front fascia vents',3500,{vents:true}),P('roof','zr-roof','Carbon roof panel',8000,{gate:'bodyKits'}),
  P('aero','zr-aero','Track aero package',15000,{gate:'bodyKits',bundle:['zr-split','zr-diff','zr-skirts','zr-wing']})],
 r8:[P('front','r8-lip','Carbon front lip',2000),P('rear','r8-diff','Carbon diffuser',3000),P('skirts','r8-skirts','Carbon side blades',2500),
  P('wing','r8-wing','Fixed carbon wing',6500,{gate:'bodyKits',wing:'gt'}),P('spoiler','r8-duck','Lid spoiler',1500),
  P('widebody','r8-wide','Widebody kit',30000,{gate:'bodyKits',wide:.07}),P('aero','r8-aero','Performance aero package',15000,{gate:'bodyKits',bundle:['r8-lip','r8-diff','r8-skirts','r8-wing']})],
 jesko:[P('front','jk-canards','Carbon canards',2000),P('rear','jk-diff','Extended diffuser',3000),P('skirts','jk-skirts','Carbon side blades',2500)]
}
export function bodyParts(key){return [...(KIT[key]||[]),...COMMON]}
export const BODY_SLOTS=['front','rear','skirts','spoiler','wing','hood','roof','vents','fenders','widebody','aero','mirrors','grille','tips','plate']
export const SLOT_NAME={front:'Front lip / splitter',rear:'Diffuser',skirts:'Side skirts',spoiler:'Spoiler',wing:'Wing',hood:'Hood',roof:'Roof',vents:'Vents',fenders:'Fenders',widebody:'Widebody',aero:'Aero package',mirrors:'Mirrors',grille:'Grille',tips:'Exhaust tips',plate:'Licence plate'}
// Aero effects of installed body parts (real downforce / drag numbers, small).
export function applyAero(p,body={}){
 const ids=Object.values(body).filter(Boolean),parts=bodyParts(p.key)
 let down=0,drag=0
 for(const id of ids){
  const b=parts.find(x=>x.id===id);if(!b)continue
  const slot=b.slot
  if(slot==='wing'){down+=.035;drag+=.04}
  else if(slot==='front'){down+=.012;drag+=.006}
  else if(slot==='rear'){down+=.012;drag+=.004}
  else if(slot==='spoiler'){down+=.01;drag+=.01}
  else if(slot==='aero'){down+=.06;drag+=.05}
  else if(slot==='widebody'||slot==='fenders'){drag+=.015}
  else if(slot==='hood'&&b.price>=10000){p.mass-=7}
  else if(slot==='roof'){p.mass-=5}
 }
 down=Math.min(.08,down);drag=Math.min(.08,drag)
 p.corner*=1+down;p.grip*=1+down*.4;p.drag*=1+drag;p.aeroTop=1/Math.cbrt(1+drag)
 return p
}

// ---------- Lighting ----------
export const GLOW_MODES=[
 {id:'off',name:'Off',price:0},{id:'solid',name:'Solid',price:SERVICE.glow},
 {id:'pulse',name:'Pulse',price:SERVICE.glowAnim,anim:true},{id:'breathe',name:'Breathe',price:SERVICE.glowAnim,anim:true},
 {id:'gradient',name:'Gradient sweep',price:SERVICE.glowAnim,anim:true},{id:'rainbow',name:'Spectrum cycle',price:SERVICE.glowAnim,anim:true},
 {id:'chase',name:'Chase',price:SERVICE.glowAnim,anim:true},{id:'strobe',name:'Police strobe',price:SERVICE.glowAnim,anim:true},
 {id:'signature',name:'Signature heartbeat',price:0,anim:true,mastery:'m-glow'}
]
export const GLOW_ZONES=['front','rear','left','right']
