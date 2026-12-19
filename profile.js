// Persistent player profile: Redline Tokens (RT), XP and level, prestige,
// mastery, achievements, challenges, ownership, builds, customization,
// performance parts, wardrobe and key bindings. RT is earned only by driving.
// There are no real-money purchases anywhere.
//
// Save safety: every write carries a checksum, the last three good saves are
// kept in rotating backups, and a damaged save falls back to the newest valid
// backup instead of wiping progress. Version 1 saves (Pass Credits) migrate
// to version 2 losslessly: 1 PC becomes 1 RT and owned upgrades stay owned.
import {applyParts,applyAero,applyStance,LEGACY} from './catalog.js?v=1'
const KEY='redline6-profile',BAK=KEY+'.bak',VERSION=2
const base=()=>({
 version:VERSION,rt:0,earned:0,spent:0,xp:0,level:1,prestige:0,character:'jayz',
 lifetime:{passes:0,highSpeed:0,veryHigh:0,nearMiss:0,exceptional:0,drifts:0,driftPoints:0,meters:0,nightMeters:0,stormMeters:0,runs:0,pbs:0,crashes:0,banked:0,bestBank:0,bestStreak:0,topSpeed:0,events:0,wins:0,golds:0,goldTypes:[],purchases:0,dropped:0,redHot:0,cleanSweep:0},
 cust:{},up:{},owned:{watch:['field'],wear:['tee-black','cap-none','shades-none','chain-none']},
 equip:{watch:'field',top:'tee-black',cap:'cap-none',shades:'shades-none',chain:'chain-none'},
 bind:{},pad:{handbrake:0},assist:{tc:true,esc:false,drift:true},
 parts:{},inv:{},mastery:{},ach:{},chal:{},events:{},builds:{},liveries:[],seen:{},
 created:Date.now(),saved:0,saves:0
})
function sum(str){let h=2166136261>>>0;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619)>>>0}return h.toString(36)}
function body(p){const {_sum,...rest}=p;return JSON.stringify(rest)}
function valid(p){
 if(!p||typeof p!=='object'||Array.isArray(p))return false
 if(p.version!==1&&p.version!==VERSION)return false
 const money=p.version===1?p.pc:p.rt
 if(typeof money!=='number'||!isFinite(money)||money<0)return false
 if(p.lifetime&&typeof p.lifetime!=='object')return false
 if(p._sum&&p._sum!==sum(body(p)))return false
 return true
}
function migrate(p){
 if(p.version===1){
  p.rt=Math.max(0,Math.floor(p.pc||0));delete p.pc
  // Owned v1 upgrade stages become owned v2 parts (see economy.js).
  p.version=VERSION;p.migratedFrom=1
 }
 return p
}
function sanitize(p){
 const n=(v,d=0)=>typeof v==='number'&&isFinite(v)?v:d
 p.rt=Math.max(0,Math.floor(n(p.rt)));p.xp=Math.max(0,n(p.xp));p.level=Math.min(100,Math.max(1,Math.floor(n(p.level,1))));p.prestige=Math.max(0,Math.floor(n(p.prestige)))
 for(const k in p.lifetime){const v=p.lifetime[k];if(Array.isArray(v))p.lifetime[k]=v.filter(x=>typeof x==='string').slice(0,32);else p.lifetime[k]=Math.max(0,n(v))}
 if(!Array.isArray(p.liveries))p.liveries=[]
 return p
}
function parse(raw){try{const p=JSON.parse(raw);return valid(p)?p:null}catch{return null}}
function load(){
 let p=null,from='main'
 try{p=parse(localStorage.getItem(KEY))}catch{}
 if(!p){
  // Damaged or missing: newest valid backup wins.
  for(let i=0;i<3&&!p;i++){try{const b=parse(localStorage.getItem(BAK+i));if(b){p=b;from='backup'+i}}catch{}}
  if(p)console.warn('Redline profile restored from',from)
 }
 if(!p)return Object.assign(base(),{_loadedFrom:'new'})
 const out=sanitize(deepFill(migrate(p),base()))
 out._loadedFrom=from
 return out
}
function deepFill(o,d){for(const k in d){if(o[k]===undefined)o[k]=d[k];else if(d[k]&&typeof d[k]==='object'&&!Array.isArray(d[k]))deepFill(o[k],d[k])}return o}
export const profile=load()
const loadedFrom=profile._loadedFrom;delete profile._loadedFrom
export const saveInfo={loadedFrom,lastError:null}
// Legacy alias: older modules read profile.pc.
Object.defineProperty(profile,'pc',{get(){return this.rt},set(v){this.rt=v},enumerable:false,configurable:true})
let timer=0,lastBackup=0
function write(){
 try{
  profile.saved=Date.now();profile.saves=(profile.saves||0)+1
  const json=body(profile),text=json.slice(0,-1)+',"_sum":"'+sum(json)+'"}'
  localStorage.setItem(KEY,text)
  // Rotate backups at most once a minute so a bad write can never replace all of them.
  if(profile.saved-lastBackup>60000){
   lastBackup=profile.saved
   for(let i=2;i>0;i--){const prev=localStorage.getItem(BAK+(i-1));if(prev)localStorage.setItem(BAK+i,prev)}
   localStorage.setItem(BAK+'0',text)
  }
  saveInfo.lastError=null
 }catch(e){saveInfo.lastError=String(e&&e.message||e)}
}
export function save(now=false){
 clearTimeout(timer)
 if(now)write();else timer=setTimeout(write,400)
}
globalThis.addEventListener?.('pagehide',()=>{clearTimeout(timer);write()})
export function exportSave(){const json=body(profile);return json.slice(0,-1)+',"_sum":"'+sum(json)+'"}'}
export function importSave(text){
 const p=parse(text);if(!p)return false
 const next=sanitize(deepFill(migrate(p),base()))
 write() // keep the current state as a backup first
 try{localStorage.setItem(BAK+'0',exportSave())}catch{}
 for(const k of Object.keys(profile))delete profile[k]
 Object.assign(profile,next);changed();save(true);return true
}
export function resetSave(){
 try{localStorage.setItem(BAK+'0',exportSave())}catch{}
 const next=base();for(const k of Object.keys(profile))delete profile[k]
 Object.assign(profile,next);changed();save(true)
}
const listeners=new Set()
export function onChange(f){listeners.add(f)}
function changed(){save();for(const f of listeners)f(profile)}
const earnHooks=new Set()
export function onEarn(f){earnHooks.add(f)}
export function earn(n,why){
 n=Math.max(0,Math.round(n));if(!n)return 0
 profile.rt+=n;profile.earned+=n;for(const f of earnHooks)f(n,why);changed();return n
}
export function spend(n){
 n=Math.max(0,Math.round(n))
 if(profile.rt<n)return false
 profile.rt-=n;profile.spent=(profile.spent||0)+n;profile.lifetime.purchases++;changed();return true
}
export function stat(k,n=1){profile.lifetime[k]=(profile.lifetime[k]||0)+n;save()}
export function commit(){changed()}

// Legacy Pass Credit table (v1). RT rewards now live in economy.js (REWARD).
export const PC={overtake:10,highSpeed:25,nearMiss:50,exceptional:100,pb:500,driftPer:1/10}
export const HIGH_SPEED=55 // m/s (198 km/h, 123 mph)

// ---------- Performance upgrades ----------
// Each stage changes the real numbers used by the physics in power.js.
export const UPGRADES={
 engine:{name:'Engine tune',stages:['Stock','Stage 1 ECU','Stage 2 cams & ECU','Stage 3 internals'],cost:[0,1500,4000,9000],
  apply:(p,s)=>{p.hp*=1+.06*s;p.nm*=1+.07*s;p.limit+=s*100}},
 boost:{name:'Turbo / Intake',stages:['Stock','Hi-flow intake','Larger turbos / velocity stacks','Race induction'],cost:[0,1200,3500,8000],
  apply:(p,s)=>{if(p.boost){p.boost*=1+.12*s;p.nm*=1+.05*s;p.boostRate*=1+.1*s}else{p.nm*=1+.025*s;p.revRate*=1+.06*s}}},
 exhaust:{name:'Exhaust',stages:['Stock','Valved cat-back','Straight pipe','Titanium race exhaust'],cost:[0,800,1800,4200],
  apply:(p,s)=>{p.nm*=1+.012*s;p.limiterPop=Math.min(.6,p.limiterPop+.1*s);p.pops=1;p.exhaustGain=1+.11*s;p.exhaustTone=s}},
 tires:{name:'Tires',stages:['Street','Sport','Semi-slick','Slick'],cost:[0,900,2400,5200],
  apply:(p,s)=>{p.grip*=1+.06*s;p.corner*=1+.05*s;p.stop*=1+.03*s}},
 brakes:{name:'Brakes',stages:['Stock','Sport pads','Big brake kit','Carbon-ceramic'],cost:[0,700,2000,4800],
  apply:(p,s)=>{p.stop*=1+.07*s}},
 suspension:{name:'Suspension',stages:['Stock','Lowering springs','Coilovers','Race geometry'],cost:[0,900,2600,5500],
  apply:(p,s)=>{p.spring*=1+.12*s;p.damping*=1+.1*s;p.rollScale*=1-.12*s;p.corner*=1+.035*s;p.steering*=1+.025*s}},
 weight:{name:'Weight reduction',stages:['Stock','Lightweight seats','Carbon panels','Stripped & caged'],cost:[0,1000,3200,7000],
  apply:(p,s)=>{p.mass*=1-.035*s}},
 trans:{name:'Transmission',stages:['Stock','Quick-shift software','Short final drive','Sequential race box'],cost:[0,800,2200,5200],
  apply:(p,s)=>{p.shift*=1-.18*s;p.final*=1+.025*s}}
}
export function upgrades(key){return profile.up[key]??={}}
// Installed performance parts per car: {category: optionId}. See catalog.js PERF.
export function parts(key){return profile.parts[key]??={}}
export const ownKey=(id,key)=>key?id+'@'+key:id
export function owns(id,key){return !!profile.inv[ownKey(id,key)]||!!(key&&profile.inv[id])}
export function grantItem(id,key){profile.inv[ownKey(id,key)]=1}
// The physics spec with this car's installed parts and body aero applied.
export function tuned(spec,installed,body,stance){
 const p=structuredClone(spec)
 applyAero(p,body||(profile.cust[spec.key]||{}).body||{})
 applyParts(p,installed||profile.parts[spec.key]||{})
 applyStance(p,stance||(profile.cust[spec.key]||{}).stance)
 p.stock=spec
 return p
}
// v1 upgrade stages become v2 parts: every stage up to the highest bought is
// owned, and the stage that was fitted stays fitted.
;(function migrateParts(){
 if(profile.partsMigrated)return
 for(const [key,u] of Object.entries(profile.up||{})){
  const fitted=profile.parts[key]??={}
  for(const [k,stages] of Object.entries(LEGACY)){
   const top=Math.max(u[k]||0,u[k+'Max']||0)
   for(let i=1;i<=top;i++){const [cat,id]=stages[i];profile.inv[id+'@'+key]=1;if(cat==='exhaust'||cat==='tires'||cat==='brakes'||cat==='suspension'||cat==='weight'||cat==='trans'||cat==='tune'){/* exclusive */}}
   const now=u[k]||0
   if(now){
    // Boost stages stack (intake, fuel, intercooler); the rest are exclusive choices.
    if(k==='boost'){for(let i=1;i<=now;i++){const [cat,id]=stages[i];fitted[cat]=id}}
    else{const [cat,id]=stages[now];fitted[cat]=id}
   }
  }
  // v1 tunes had no prerequisites; keep them working by owning and fitting what v2 needs.
  if(fitted.tune==='stage2'||fitted.tune==='stage3'){fitted.intake??='cai';fitted.exhaust??='catback';profile.inv['cai@'+key]=1;profile.inv['catback@'+key]=1}
  if(fitted.tune==='stage3'){fitted.fuel='race';fitted.internals='forged';profile.inv['race@'+key]=1;profile.inv['forged@'+key]=1}
  if(fitted.intercooler==='fmic'&&!['gtr','m5','zr1x','jesko'].includes(key))delete fitted.intercooler
 }
 profile.partsMigrated=1
})()

// ---------- Visual customization ----------
export const FINISHES=['gloss','metallic','pearl','satin','matte','chrome']
export const WRAPS=['none','stripes','twin-stripes','carbon','camo','gradient','checker','livery']
export function custom(key){
 return profile.cust[key]??={paint:null,finish:'metallic',rim:null,caliper:null,glow:null,tint:.55,ride:0,
  wrap:'none',wrapColor:'#111111',number:'',side:'',sideColor:'#ffffff',sideAt:.5,sideSize:1,splitter:false,wing:false}
}

// ---------- Store catalogue (original designs only) ----------
export const WATCHES=[
 {id:'field',name:'Fieldline 40',maker:'Ardenne',price:0,shape:'round',metal:'#c9ccd1',dial:'#1d2228',bezel:'plain',hands:'#f2f2f2',note:'Brushed steel field watch'},
 {id:'diver',name:'Abyssal 300 Diver',maker:'Ardenne',price:2500,shape:'round',metal:'#d5d8dc',dial:'#0c1217',bezel:'diver',accent:'#0c1217',hands:'#eaf7ea',note:'Ceramic dive bezel, 300 m'},
 {id:'gmt',name:'Meridian Dual-Time',maker:'Ardenne',price:4200,shape:'round',metal:'#d5d8dc',dial:'#111',bezel:'twotone',accent:'#b3202b',accent2:'#1f3f8f',hands:'#fff',note:'Two-tone 24-hour bezel'},
 {id:'fluted',name:'Regent Fluted 36',maker:'Valcour',price:7800,shape:'round',metal:'#d8b56a',dial:'#d9c391',bezel:'fluted',hands:'#5a4317',note:'Solid gold, fluted bezel'},
 {id:'octa',name:'Octavian Royale 41',maker:'Valcour',price:9500,shape:'octagon',metal:'#cfd3d8',dial:'#20335c',bezel:'octagon',hands:'#fff',note:'Eight-screw octagonal bezel, grid dial'},
 {id:'porthole',name:'Maréa Porthole 40',maker:'Sorel & Fils',price:12000,shape:'porthole',metal:'#d2d5d9',dial:'#2b4766',bezel:'porthole',hands:'#fff',note:'Cushion case, horizontal-groove dial'},
 {id:'tonneau',name:'Vortex T-01 Skeleton',maker:'Kestrel Lab',price:16000,shape:'tonneau',metal:'#2b2d31',dial:'#00000000',bezel:'skeleton',accent:'#ff5a1f',hands:'#ff5a1f',note:'Carbon tonneau, skeleton movement'},
 {id:'prisma',name:'Prisma Astra Tourbillon',maker:'Halcyon & Co',price:25000,shape:'round',metal:'#e8e1d3',dial:'#0a0a14',bezel:'gems',hands:'#fff',note:'Rainbow gem-set bezel, floating tourbillon'}
]
export const WEAR=[
 {id:'tee-black',slot:'top',name:'Black tee',price:0,color:'#1a1a1c'},
 {id:'tee-white',slot:'top',name:'White tee',price:150,color:'#ececec'},
 {id:'hoodie-grey',slot:'top',name:'Heather hoodie',price:450,color:'#7d8187'},
 {id:'bomber-olive',slot:'top',name:'Olive bomber',price:900,color:'#4b5232'},
 {id:'race-red',slot:'top',name:'Race jacket — red',price:1400,color:'#b51e22',trim:'#f0f0f0'},
 {id:'race-blue',slot:'top',name:'Race jacket — blue',price:1400,color:'#1d3f8a',trim:'#e9b521'},
 {id:'leather',slot:'top',name:'Leather moto jacket',price:2200,color:'#151313'},
 {id:'cap-none',slot:'cap',name:'No cap',price:0},
 {id:'cap-black',slot:'cap',name:'Black cap',price:200,color:'#121212'},
 {id:'cap-red',slot:'cap',name:'Team cap',price:300,color:'#b51e22'},
 {id:'shades-none',slot:'shades',name:'No glasses',price:0},
 {id:'shades-aviator',slot:'shades',name:'Gold aviators',price:600,color:'#c9a24a'},
 {id:'shades-wrap',slot:'shades',name:'Black wraps',price:500,color:'#111'},
 {id:'chain-none',slot:'chain',name:'No chain',price:0},
 {id:'chain-gold',slot:'chain',name:'Gold rope chain',price:1800,color:'#d9b24c'},
 {id:'chain-ice',slot:'chain',name:'Iced tennis chain',price:3500,color:'#e8f4ff'}
]
// Placeholder figures until the STL models and reference sheets are supplied.
export const CHARACTERS=[
 {id:'jayz',name:'JayZ',skin:'#6b4630',height:1.85,build:1.05,hair:'#111'},
 {id:'twins',name:'Twins',skin:'#c58c64',height:1.76,build:.95,hair:'#2a1a10',pair:true},
 {id:'lacey',name:'Lacey',skin:'#e9c3a4',height:1.68,build:.86,hair:'#c99a4a',long:true}
]
export function equipped(slot){return WEAR.find(w=>w.id===profile.equip[slot])}
export function watch(){return WATCHES.find(w=>w.id===profile.equip.watch)||WATCHES[0]}
export function character(){return CHARACTERS.find(c=>c.id===profile.character)||CHARACTERS[0]}

// ---------- Key bindings ----------
export const ACTIONS=[
 ['KeyW','Throttle','KeyW'],['KeyS','Brake / reverse','KeyS'],['KeyA','Steer left','KeyA'],['KeyD','Steer right','KeyD'],
 ['Handbrake','Handbrake','Space'],['Rev','Clutch in / free rev','KeyN'],['KeyE','Shift up','KeyE'],['KeyQ','Shift down','KeyQ'],
 ['KeyC','Camera','KeyC'],['KeyL','Headlights','KeyL'],['KeyR','Reset car','KeyR'],['KeyO','Photo mode','KeyO']
]
export function binding(action){return profile.bind[action]||ACTIONS.find(a=>a[0]===action)?.[2]}
export function inverse(){
 const m={}
 for(const [a] of ACTIONS){const k=binding(a);if(k)m[k]=a}
 return m
}
