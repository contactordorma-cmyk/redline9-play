// Garage shop logic (no three.js): the per-car build schema, migration of old
// customization saves, wheel fitment and anti-clipping limits, level gates and
// itemised pricing. The workshop UI (workshop.js) and the in-world renderer
// (mods.js) both read builds through normalize(); prices are charged only by
// commitBuild(). Ownership lives in profile.inv: '<id>@<car>' for per-car
// items, 'wrap:<id>' for wraps (owned once, fit every car).
import {profile,owns,grantItem,spend,commit,parts} from './profile.js?v=9'
import {SERVICE,FINISH_LIST,FINISH_BY,PANELS,GATES,rarityOf,bodyParts,stanceLimits,STANCE_CARS,PERF,perfOption,fits,missing} from './catalog.js?v=1'
import {WHEELS,WHEEL_FINISHES,BRAKE_CALIPERS,BRAKE_ROTORS,wheelInfo} from './wheels.js?v=1'
import {WRAP_LIST,WRAPS_BY_ID} from './wraps.js?v=1'

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const HEX=/^#[0-9a-f]{6}$/i
const hex=(v,d=null)=>typeof v==='string'&&HEX.test(v)?v.toLowerCase():d

// ---------- Factory fitment (rim diameter in inches, rim width in inches) ----------
export const FITMENT={
 rs:{front:[20,9.5],rear:[21,12.5]},svj:{front:[20,9],rear:[21,13]},gtr:{front:[20,10],rear:[20,10.5]},
 m5:{front:[20,9.5],rear:[20,10.5]},rcf:{front:[19,9],rear:[19,10]},gt:{front:[19,9.5],rear:[19,10]},
 zr1x:{front:[20,10],rear:[21,12]},r8:{front:[20,8.5],rear:[20,11]},jesko:{front:[20,9.5],rear:[21,12.5]}
}
const fit=key=>FITMENT[key]||{front:[19,9],rear:[19,10]}
// Diameter choices keep the factory rolling diameter (plus-sizing), so the
// tyre never grows into the arch: the sidewall gets thinner as the rim grows.
export function wheelRange(key,axle){
 const [d,w]=fit(key)[axle]
 return {diameter:[d-1,d+2],width:[w-1.5,w+1.5],offset:[-12,20],profile:[-1,1]}
}
export const TYRE_BRANDS=['','REDLINE','APEX','TORQUE','NINE R','GRIPMAX R9']

// ---------- Car-exclusive mastery cosmetics ----------
// economy.js grants '<id>@<car>' at each mastery level; these are what they unlock.
export const SIGNATURE={rs:['Apex Lime','#9fcf2a'],svj:['Arancio Fuoco','#ff6417'],gtr:['Midnight Opal','#262c6e'],m5:['Isle Teal','#0d8a8a'],
 rcf:['Solar Flare','#ffae00'],gt:['Fury Blue','#1f63ff'],zr1x:['Torchlight Yellow','#ffd01f'],r8:['Kinetic Green','#2fbf5b'],jesko:['Glacier Pearl','#dce8f3']}
export const GOLD_LEAF='#c9a54c'
export const MASTERY_ITEM={'m-plate':1,'m-paint':2,'m-wheel':4,'m-livery':5,'m-glow':6,'m-caliper':8,'m-wrap':9}
export const TINTABLE_CHROME=['chrome','black-chrome']
function masteryLocks(key,b){
 const out=[],need=(id,label)=>{if(!owns(id,key))out.push(label+': Mastery '+MASTERY_ITEM[id])}
 if(b.plate.frame)need('m-plate','Mastery plate frame')
 if(b.paint&&b.paint===SIGNATURE[key]?.[1])need('m-paint',SIGNATURE[key][0]+' signature paint')
 if(['front','rear'].some(a=>b.wheels[a].finish==='mastery-bronze'||b.wheels[a].lipFinish==='mastery-bronze'))need('m-wheel','Mastery bronze wheels')
 if(b.glow.mode==='signature')need('m-glow','Signature underglow')
 if(b.brakes.color===GOLD_LEAF)need('m-caliper','Gold-leaf calipers')
 if(b.wrap&&TINTABLE_CHROME.includes(b.wrap.id)&&b.wrap.color)need('m-wrap','Mastery chrome tint')
 return out
}

// Cars with extended stance ranges (RC F, M5, Mustang) get the deepest options.
export const STANCE_PLUS=STANCE_CARS

// ---------- Defaults ----------
const axleDefault=()=>({id:'factory',diameter:null,width:null,offset:0,finish:null,color:'#b01020',lipFinish:null,lipColor:'#b01020',profile:0})
export function defaultBuild(){
 return {
  v:2,paint:null,finish:'factory',color2:'#11c6a8',panels:{},twoTone:null,chromeDelete:false,
  tint:.55,headTint:0,tailTint:0,wrap:null,livery:null,
  wheels:{split:false,front:axleDefault(),rear:axleDefault(),lettering:'',letterColor:'#f2f2f0'},
  brakes:{caliper:'factory',rotor:'plain',color:null},
  stance:{rideF:0,rideR:0,camberF:0,camberR:0,trackF:0,trackR:0,stiff:1,aired:false,kit:false},
  body:{},glow:{mode:'off',color:'#00b7ff',color2:'#ff2bd6',speed:1,zones:{front:true,rear:true,left:true,right:true}},
  interior:null,accent:null,plate:{text:'',style:'euro',frame:false}
 }
}

// ---------- Migration of version 1 customization ----------
const OLD_WRAP={carbon:'carbon',camo:'camo-woodland',gradient:'gradient',checker:'checker',livery:'livery',stripes:'livery','twin-stripes':'livery'}
function migrate(c,key){
 const b=defaultBuild()
 b.paint=hex(c.paint)
 b.finish=c.finish&&FINISH_BY[c.finish]?c.finish:c.paint?'metallic':'factory'
 if(typeof c.tint==='number')b.tint=clamp(c.tint,0,1)
 if(hex(c.rim)){for(const a of ['front','rear'])b.wheels[a]={...b.wheels[a],finish:'custom',color:hex(c.rim)}}
 if(hex(c.caliper))b.brakes.color=hex(c.caliper)
 if(hex(c.glow))b.glow={...b.glow,mode:'solid',color:hex(c.glow)}
 if(c.ride)b.stance.rideF=b.stance.rideR=-Math.round(c.ride*12)
 if(c.wrap&&c.wrap!=='none'&&OLD_WRAP[c.wrap])b.wrap={id:OLD_WRAP[c.wrap],color:hex(c.wrapColor)||undefined}
 // Old side text and race number become livery layers.
 const layers=[]
 if(c.number)layers.push({id:'m1',decal:'num-roundel',text:{value:String(c.number).slice(0,3)},view:'side',x:c.sideAt??.5,y:.42,scale:.16*(c.sideSize||1),rot:0,color:'#ffffff',color2:'#111111',opacity:1,mirror:true})
 if(c.side)layers.push({id:'m2',text:{value:String(c.side).slice(0,18),font:'Race',italic:true},view:'side',x:c.sideAt??.5,y:.62,scale:.3*(c.sideSize||1),rot:0,color:hex(c.sideColor)||'#ffffff',opacity:1,mirror:true})
 if(layers.length)b.livery={version:1,layers}
 const kit=bodyParts(key)
 if(c.splitter){const p=kit.find(x=>x.slot==='front');if(p){b.body.front=p.id;grantItem(p.id,key)}}
 if(c.wing){const p=kit.find(x=>x.slot==='wing');if(p){b.body.wing=p.id;grantItem(p.id,key)}}
 // Everything the player had applied in v1 was paid for: own it now.
 if(b.finish!=='factory'&&b.finish!=='gloss')grantItem('fin:'+b.finish,key)
 if(b.wrap)grantItem('wrap:'+b.wrap.id)
 if(b.glow.mode!=='off')grantItem('glow:solid',key)
 if(b.tint!==.55)grantItem('tint',key)
 return b
}

// ---------- Normalize: any stored build → a valid, clipping-safe build ----------
export function normalize(c,key){
 // A car with no saved build starts from the default, normalised like any other build
 // (factory wheel sizes filled in), so normalize() is idempotent.
 if(!c||typeof c!=='object')c=defaultBuild()
 const b=c.v===2?structuredClone(c):migrate(c,key)
 const d=defaultBuild()
 for(const k of Object.keys(d))if(b[k]===undefined)b[k]=structuredClone(d[k])
 b.paint=hex(b.paint)
 if(b.finish!=='factory'&&!FINISH_BY[b.finish])b.finish='factory'
 b.color2=hex(b.color2,d.color2)
 for(const k of Object.keys(b.panels||{}))if(!PANELS.some(p=>p.id===k)||!(hex(b.panels[k])||['carbon','black','body'].includes(b.panels[k])))delete b.panels[k]
 b.twoTone=hex(b.twoTone)
 b.chromeDelete=!!b.chromeDelete
 for(const k of ['tint','headTint','tailTint'])b[k]=clamp(+b[k]||0,0,1)
 if(b.wrap&&!WRAPS_BY_ID[b.wrap.id])b.wrap=null
 if(b.wrap)b.wrap={id:b.wrap.id,color:hex(b.wrap.color)||undefined,color2:hex(b.wrap.color2)||undefined}
 if(b.livery&&!Array.isArray(b.livery.layers))b.livery=null
 // Wheels
 const W=b.wheels={...d.wheels,...b.wheels}
 for(const a of ['front','rear']){
  const w=W[a]={...axleDefault(),...W[a]},r=wheelRange(key,a),[fd,fw]=fit(key)[a]
  if(w.id!=='factory'&&!wheelInfo(w.id))w.id='factory'
  w.diameter=w.diameter==null?fd:clamp(Math.round(+w.diameter),r.diameter[0],r.diameter[1])
  w.width=w.width==null?fw:clamp(Math.round(+w.width*2)/2,r.width[0],r.width[1])
  w.offset=clamp(Math.round(+w.offset||0),r.offset[0],r.offset[1])
  w.profile=clamp(+w.profile||0,-1,1)
  w.color=hex(w.color,'#b01020');w.lipColor=hex(w.lipColor,'#b01020')
  if(w.finish&&!WHEEL_FINISHES[w.finish])w.finish=null
  if(w.lipFinish&&!WHEEL_FINISHES[w.lipFinish])w.lipFinish=null
 }
 if(!W.split)W.rear={...W.rear,id:W.front.id,finish:W.front.finish,color:W.front.color,lipFinish:W.front.lipFinish,lipColor:W.front.lipColor,offset:W.front.offset,profile:W.front.profile}
 W.lettering=TYRE_BRANDS.includes(W.lettering)?W.lettering:''
 W.letterColor=hex(W.letterColor,'#f2f2f0')
 // Brakes
 const B=b.brakes={...d.brakes,...b.brakes}
 if(B.caliper!=='factory'&&!BRAKE_CALIPERS.includes(B.caliper))B.caliper='factory'
 if(!BRAKE_ROTORS.includes(B.rotor))B.rotor='plain'
 // Carbon-ceramic rotors only with the carbon-ceramic brake kit installed (looks match physics).
 if(B.rotor==='carbon-ceramic'&&parts(key).brakes!=='ccb')B.rotor='drilled-slotted'
 B.color=hex(B.color)
 // Stance within the limits of the installed suspension (and the stance kit)
 const S=b.stance={...d.stance,...b.stance},lim=limits(key,b)
 for(const k of ['rideF','rideR','camberF','camberR','trackF','trackR','stiff'])S[k]=clamp(+S[k]||0,lim[k][0],lim[k][1])
 if(!lim.air)S.aired=false
 // Anti-clipping: outward poke (offset + track + extra rim width) within what the fenders cover.
 for(const a of ['front','rear']){
  const w=W[a],F=a==='front'?'trackF':'trackR',cover=fenderCover(key,b),[,fw]=fit(key)[a]
  const extra=(w.id==='factory'?0:(w.width-fw)*25.4/2)
  let poke=w.offset+S[F]+Math.max(0,extra)
  if(poke>cover){const over=poke-cover;const t=Math.min(over,Math.max(0,S[F]-lim[F][0]));S[F]-=t;w.offset-=over-t}
 }
 // Body parts: only parts made for this car; an aero package fits its bundle.
 const kit=bodyParts(key),body={}
 for(const [slot,id] of Object.entries(b.body||{})){const p=kit.find(x=>x.id===id&&x.slot===slot);if(p)body[slot]=id}
 if(body.aero){const pk=kit.find(x=>x.id===body.aero);for(const id of pk.bundle||[]){const p=kit.find(x=>x.id===id);if(p)delete body[p.slot]}}
 if(body.widebody)delete body.fenders
 b.body=body
 // Lighting
 const G=b.glow={...d.glow,...b.glow,zones:{...d.glow.zones,...(b.glow?.zones||{})}}
 if(!['off','solid','pulse','breathe','gradient','rainbow','chase','strobe','signature'].includes(G.mode))G.mode='off'
 G.color=hex(G.color,d.glow.color);G.color2=hex(G.color2,d.glow.color2);G.speed=clamp(+G.speed||1,.25,3)
 b.interior=hex(b.interior);b.accent=hex(b.accent)
 b.plate={text:String(b.plate?.text||'').toUpperCase().replace(/[^A-Z0-9 \-]/g,'').slice(0,8),style:['euro','us','jdm','none'].includes(b.plate?.style)?b.plate.style:'euro',frame:!!b.plate?.frame}
 return b
}
// Fender coverage for outward wheel poke, mm per side.
export function fenderCover(key,b){
 const kit=bodyParts(key),ids=Object.values(b.body||{})
 let wide=0
 for(const id of ids){const p=kit.find(x=>x.id===id);if(p?.wide)wide=Math.max(wide,p.wide)}
 return 16+wide*1000*.5
}
export function limits(key,b){
 const susp=parts(key).suspension||'stock'
 // The kit's extended ranges preview before purchase; quote() charges for the
 // kit and buildLocks() gates it, so an unpaid kit can never be committed.
 const L=stanceLimits(key,susp,!!b.stance?.kit)
 // Widebody / flares open more track width.
 const cover=fenderCover(key,b)-16
 L.trackF=[L.trackF[0],L.trackF[1]+cover*.8];L.trackR=[L.trackR[0],L.trackR[1]+cover*.8]
 return L
}

// The build currently stored for a car (normalized, never null).
export function getBuild(key){
 const raw=profile.cust[key]
 const b=normalize(raw,key)
 if(!raw||raw.v!==2){profile.cust[key]=b;commit()}
 return b
}

// ---------- Gates ----------
// Returns null when available, else a short reason ("Level 30", "Needs Clean Sweep"...).
export function lockReason(item){
 const lv=profile.prestige>0?Infinity:profile.level
 if(item.gate&&GATES[item.gate]&&lv<GATES[item.gate].level)return 'Level '+GATES[item.gate].level
 if(item.level&&lv<item.level)return 'Level '+item.level
 return null
}
export function wheelLock(w){
 const g=w.tier==='standard'?null:'advWheels'
 const lv=Math.max(w.level||1,g?GATES.advWheels.level:1)
 return lockReason({level:lv})
}
// Wraps: level, achievement, per-car mastery and prestige requirements (wraps.js req).
export function wrapLock(w,key,masteryLevel){
 if(owns('wrap:'+w.id))return null
 const out=[]
 const lv=profile.prestige>0?Infinity:profile.level
 if(w.level&&lv<w.level)out.push('Level '+w.level)
 const r=w.req||{}
 if(r.prestige&&profile.prestige<r.prestige)out.push('Prestige '+r.prestige)
 if(r.achievement&&!profile.ach[r.achievement])out.push(achName(r.achievement))
 if(r.mastery&&(masteryLevel?.(key)||0)<r.mastery)out.push('Mastery '+r.mastery)
 return out.length?out.join(' · '):null
}
let achNames={}
export function setAchievementNames(list){achNames=Object.fromEntries(list.map(a=>[a.id,a.name]))}
const achName=id=>achNames[id]||id

// ---------- Pricing: itemised cost of turning build a into build b ----------
// Each line: {label, price, own?: inventory id to grant, key?: car (per-car)}.
// Owned items are free to reinstall. Services (respray, recolour) are charged per change.
export function quote(key,a,b){
 const L=[],add=(label,price,own,perCar=true)=>{if(price>0&&!(own&&owns(own,perCar?key:undefined)))L.push({label,price,own,perCar})}
 if(b.paint!==a.paint&&b.paint)add('Respray',SERVICE.colour)
 if(b.finish!==a.finish&&b.finish!=='factory'){const f=FINISH_BY[b.finish];if(f)add(f.name+' finish',f.price,'fin:'+f.id)}
 if(b.finish==='shift'&&b.color2!==a.color2&&a.finish==='shift')add('Shift colour respray',SERVICE.colour)
 for(const p of PANELS){
  const x=a.panels[p.id],y=b.panels[p.id]
  if(y&&y!==x)add(p.name+(y==='carbon'?' · carbon':' · paint'),y==='carbon'?SERVICE.panel*6:SERVICE.panel)
 }
 if(b.twoTone&&b.twoTone!==a.twoTone)add('Two-tone',SERVICE.twoTone)
 if(b.chromeDelete&&!a.chromeDelete)add('Chrome delete',SERVICE.chromeDelete,'chromedelete')
 if(b.tint!==a.tint)add('Window tint',SERVICE.tint,'tint')
 if(b.headTint!==a.headTint||b.tailTint!==a.tailTint)add('Light tint',SERVICE.lightTint,'lighttint')
 if(b.wrap&&(b.wrap.id!==a.wrap?.id)){const w=WRAPS_BY_ID[b.wrap.id];add(w.name+' wrap',w.price,'wrap:'+w.id,false)}
 if(b.wrap&&a.wrap&&b.wrap.id===a.wrap.id&&(b.wrap.color!==a.wrap.color||b.wrap.color2!==a.wrap.color2))add('Wrap recolour',SERVICE.colour)
 // Wheels: a design is bought once per car (both axles); recolours are a service.
 for(const ax of ['front','rear']){
  const x=a.wheels[ax],y=b.wheels[ax]
  if(y.id!=='factory'&&y.id!==x.id){const w=wheelInfo(y.id);if(!L.some(l=>l.own==='wheel:'+w.id))add(w.name+' wheels',w.price,'wheel:'+w.id)}
  if(y.color!==x.color&&/^custom/.test(y.finish||''))add('Wheel recolour ('+ax+')',SERVICE.wheelColour)
  if(y.finish!==x.finish&&y.id===x.id&&y.finish)add('Wheel refinish ('+ax+')',SERVICE.wheelColour)
 }
 if(b.wheels.lettering&&b.wheels.lettering!==a.wheels.lettering)add('Tyre lettering',SERVICE.tyreLettering,'lettering')
 if(b.brakes.caliper!==a.brakes.caliper&&b.brakes.caliper!=='factory')add(caliperName(b.brakes.caliper)+' calipers',CALIPER_PRICE[b.brakes.caliper],'cal:'+b.brakes.caliper)
 if(b.brakes.rotor!==a.brakes.rotor&&b.brakes.rotor!=='plain')add(rotorName(b.brakes.rotor)+' rotors',ROTOR_PRICE[b.brakes.rotor],'rot:'+b.brakes.rotor)
 if(b.brakes.color&&b.brakes.color!==a.brakes.color)add('Caliper colour',SERVICE.caliper)
 if(b.stance.kit&&!a.stance.kit)add('Advanced stance kit',6000,'stancekit')
 const kit=bodyParts(key)
 for(const [slot,id] of Object.entries(b.body))if(a.body[slot]!==id){const p=kit.find(x=>x.id===id);if(p)add(p.name,p.price,p.id)}
 if(b.glow.mode!=='off'&&b.glow.mode!=='signature'&&b.glow.mode!==a.glow.mode){const anim=b.glow.mode!=='solid';add(anim?'Animated underglow':'Underglow',anim?SERVICE.glowAnim:SERVICE.glow,anim?'glow:anim':'glow:solid')}
 if(b.interior&&b.interior!==a.interior)add('Interior ambient lighting',SERVICE.interior,'interior')
 if(b.accent&&b.accent!==a.accent)add('Headlight accent',SERVICE.accent,'accent')
 if((b.plate.text!==a.plate.text&&b.plate.text)||b.plate.style!==a.plate.style||b.plate.frame!==a.plate.frame)add('Licence plate',SERVICE.plate)
 return L
}
export const CALIPER_PRICE={'2-pot':600,'4-pot':1200,'6-pot':2500,'8-pot':4500,monoblock:6500}
export const ROTOR_PRICE={drilled:900,slotted:900,'drilled-slotted':1500,'carbon-ceramic':0}
export const caliperName=id=>({'2-pot':'2-piston','4-pot':'4-piston','6-pot':'6-piston','8-pot':'8-piston',monoblock:'Monoblock race',factory:'Factory'}[id]||id)
export const rotorName=id=>({plain:'Plain',drilled:'Cross-drilled',slotted:'Slotted','drilled-slotted':'Drilled & slotted','carbon-ceramic':'Carbon-ceramic'}[id]||id)
export const total=lines=>lines.reduce((s,l)=>s+l.price,0)

// Locks for the parts of a build that the player cannot have yet.
export function buildLocks(key,b,masteryLevel){
 const out=[]
 for(const ax of ['front','rear']){const w=b.wheels[ax];if(w.id!=='factory'&&!owns('wheel:'+w.id,key)){const r=wheelLock(wheelInfo(w.id));if(r)out.push(wheelInfo(w.id).name+': '+r)}}
 if(b.wrap&&!owns('wrap:'+b.wrap.id)){const r=wrapLock(WRAPS_BY_ID[b.wrap.id],key,masteryLevel);if(r)out.push(WRAPS_BY_ID[b.wrap.id].name+': '+r)}
 const kit=bodyParts(key)
 for(const id of Object.values(b.body))if(!owns(id,key)){const p=kit.find(x=>x.id===id);const r=p&&lockReason(p);if(r)out.push(p.name+': '+r)}
 if(b.stance.kit&&!owns('stancekit',key)){const r=lockReason({gate:'stance'});if(r)out.push('Stance kit: '+r)}
 out.push(...masteryLocks(key,b))
 return out
}

// Charge and commit. Returns {ok, spent, granted, reason}.
// extra: lines priced outside quote() (the livery editor's vinyl layers),
// {label, price, grants?: [global inventory ids]}.
export function commitBuild(key,b,masteryLevel,extra=[]){
 const a=getBuild(key),n=normalize(b,key)
 const locks=buildLocks(key,n,masteryLevel)
 if(locks.length)return {ok:false,reason:locks[0]}
 const lines=[...quote(key,a,n),...extra.filter(l=>l.price>0||l.grants?.length)],cost=total(lines)
 if(cost>profile.rt)return {ok:false,reason:'Not enough RT'}
 if(cost&&!spend(cost))return {ok:false,reason:'Not enough RT'}
 const granted=[]
 for(const l of lines){if(l.own){grantItem(l.own,l.perCar?key:undefined);granted.push(l)}for(const g of l.grants||[])grantItem(g)}
 profile.cust[key]=n;commit()
 return {ok:true,spent:cost,granted,lines}
}

// ---------- Performance parts (dyno tab) ----------
export function perfLock(o){return o.level?lockReason({gate:o.level}):null}
export function perfState(key,spec,cat,o){
 const inst=parts(key)
 if(!fits(o,spec,inst))return {state:'nofit'}
 const own=o.price===0||owns(o.id,key)
 const miss=missing(o,inst)
 return {state:inst[cat]===o.id||(!inst[cat]&&o.price===0)?'installed':own?'owned':'buy',lock:own?null:perfLock(o),missing:miss}
}
// Buy (if needed) and install a performance part. Returns {ok, reason}.
export function installPart(key,spec,cat,id){
 const o=perfOption(cat,id),inst=parts(key)
 if(!o||!fits(o,spec,inst))return {ok:false,reason:'Does not fit this car'}
 const m=missing(o,inst);if(m.length)return {ok:false,reason:'Needs '+m.join(' and ')}
 const own=o.price===0||owns(o.id,key)
 if(!own){const l=perfLock(o);if(l)return {ok:false,reason:l};if(!spend(o.price))return {ok:false,reason:'Not enough RT'};grantItem(o.id,key)}
 if(o.price===0)delete inst[cat];else inst[cat]=o.id
 // Removing a part another installed part needs removes the dependant too.
 for(const [c2,id2] of Object.entries(inst)){const o2=perfOption(c2,id2);if(o2&&missing(o2,inst).length)delete inst[c2]}
 commit();return {ok:true,bought:!own,price:own?0:o.price,rarity:rarityOf(o.price)}
}
export {PERF,WHEELS,WRAP_LIST,FINISH_LIST,PANELS}
