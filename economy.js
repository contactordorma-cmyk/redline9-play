// Progression and economy: Redline Tokens (RT) rewards, XP and levels 1–100,
// prestige, per-car mastery, achievements, daily/weekly challenges, event
// records, item ownership and multiple builds per car. Everything persists in
// profile.js (checksummed, with rotating backups).
//
// Score and RT are separate: score is points on the road; RT is the currency.
// Rates were tuned with Tests/balance-sim.mjs (see BALANCE.md): an average
// player earns about 1,500–3,000 RT per hour.
import {profile,earn,spend,save,commit,stat,owns,grantItem,parts} from './profile.js?v=9'
import {GATES,RARITY_BY,rarityOf} from './catalog.js?v=1'

// ---------- Reward table ----------
export const REWARD={
 bankDiv:65,          // RT per banked combo: points / 65
 bankMin:2,           // smallest RT payout for a banked combo
 driftDiv:35,         // RT per drift chain: points / 35
 perKm:6,             // RT per km driven
 pb:300,              // new personal-best score on a car
 runBonus:40,         // completing a run of 2+ minutes without totalling
 xpPerPoint:.25,      // XP per banked/drift point
 xpPerKm:40,
 levelRT:l=>150+20*l+(l%5===0?500:0)+(l%10===0?1000:0)
}

// ---------- Listeners (toasts, celebrations) ----------
const hooks=new Set()
export function onEconomy(f){hooks.add(f);return ()=>hooks.delete(f)}
function tell(kind,data){for(const f of hooks){try{f(kind,data)}catch(e){console.warn(e)}}}

export function grant(rt,why,xp=0){
 rt=Math.max(0,Math.round(rt))
 if(rt)earn(rt,why)
 if(xp)addXP(xp,why)
 if(rt||xp)tell('grant',{rt,xp,why})
 return rt
}

// ---------- Levels ----------
export const MAX_LEVEL=100
export function xpToNext(l){return Math.round(900+210*(l-1)+9*(l-1)**2)}
export function totalXPFor(l){let t=0;for(let i=1;i<l;i++)t+=xpToNext(i);return t}
export function levelProgress(){
 const need=profile.level>=MAX_LEVEL?1:xpToNext(profile.level)
 return {level:profile.level,prestige:profile.prestige,xp:profile.xp,need,frac:profile.level>=MAX_LEVEL?1:Math.min(1,profile.xp/need)}
}
export function addXP(n,why){
 n=Math.max(0,Math.round(n));if(!n)return
 profile.xp+=n
 while(profile.level<MAX_LEVEL&&profile.xp>=xpToNext(profile.level)){
  profile.xp-=xpToNext(profile.level);profile.level++
  const rt=REWARD.levelRT(profile.level)
  earn(rt,'level')
  const unlocks=Object.entries(GATES).filter(([,g])=>g.level===profile.level).map(([id,g])=>({id,name:g.name}))
  tell('level',{level:profile.level,rt,unlocks})
 }
 if(profile.level>=MAX_LEVEL)profile.xp=Math.min(profile.xp,xpToNext(MAX_LEVEL-1))
 save()
}
export function gateLevel(gate){return GATES[gate]?.level||1}
export function unlocked(gate){return !gate||profile.prestige>0||profile.level>=gateLevel(gate)}
export function canPrestige(){return profile.level>=MAX_LEVEL}
// Prestige: level returns to 1; every car, part, cosmetic and RT is kept. Each
// prestige adds a badge, unlocks Prestige-rarity items and pays a bonus.
export function prestige(){
 if(!canPrestige())return false
 profile.prestige++;profile.level=1;profile.xp=0
 const rt=25000*profile.prestige;earn(rt,'prestige')
 tell('prestige',{prestige:profile.prestige,rt});commit();return true
}

// ---------- Vehicle mastery ----------
export const MASTERY_STEPS=[0,400,1000,1900,3100,4700,6800,9400,12600,16500,21000] // level 0..10
export function mastery(key){
 return profile.mastery[key]??={xp:0,km:0,passes:0,wins:0,top:0,streak:0,drift:0,trials:0,upgrades:0,events:0,claimed:[]}
}
export function masteryLevel(key){const m=mastery(key);let l=0;for(let i=1;i<MASTERY_STEPS.length;i++)if(m.xp>=MASTERY_STEPS[i])l=i;return l}
export function masteryProgress(key){
 const l=masteryLevel(key),m=mastery(key)
 if(l>=10)return {level:10,frac:1,xp:m.xp,next:null}
 const a=MASTERY_STEPS[l],b=MASTERY_STEPS[l+1];return {level:l,frac:(m.xp-a)/(b-a),xp:m.xp,next:b}
}
// Car-exclusive rewards per mastery level. Ids are owned per car.
export function masteryRewards(key,label=''){
 return [
  {level:1,id:'m-plate',name:label+' mastery plate frame',kind:'plate',rt:500},
  {level:2,id:'m-paint',name:'Signature paint colour',kind:'paint',rt:750},
  {level:3,id:'m-badge',name:'Bronze mastery badge',kind:'badge',rt:1000},
  {level:4,id:'m-wheel',name:'Mastery wheel finish (bronze)',kind:'wheelFinish',rt:1250},
  {level:5,id:'m-livery',name:'Exclusive racing livery',kind:'livery',rt:2000},
  {level:6,id:'m-glow',name:'Signature underglow animation',kind:'glow',rt:2500},
  {level:7,id:'m-badge2',name:'Silver mastery badge',kind:'badge',rt:3000},
  {level:8,id:'m-caliper',name:'Gold-leaf calipers',kind:'caliper',rt:4000},
  {level:9,id:'m-wrap',name:'Mastery chrome wrap tint',kind:'wrapTint',rt:5000},
  {level:10,id:'m-master',name:'Gold mastery badge + Prestige Obsidian eligibility',kind:'badge',rt:10000}
 ]
}
// Mastery XP sources (per car). Milestones pay once.
function mxp(key,n,why){
 if(!key||!(n>0))return
 const before=masteryLevel(key),m=mastery(key)
 m.xp+=n
 const after=masteryLevel(key)
 if(after>before){
  for(let l=before+1;l<=after;l++){
   const r=masteryRewards(key).find(x=>x.level===l)
   if(r&&!m.claimed.includes(l)){m.claimed.push(l);grantItem(r.id,key);earn(r.rt,'mastery');tell('mastery',{key,level:l,reward:r})}
  }
 }
}

// ---------- Achievements ----------
const L=()=>profile.lifetime
export const ACHIEVEMENTS=[
 {id:'first-pass',name:'First Blood',desc:'Make your first overtake.',test:()=>L().passes>=1,rt:100,xp:100},
 {id:'pass-100',name:'Through Traffic',desc:'100 overtakes.',test:()=>L().passes>=100,rt:500,xp:500},
 {id:'pass-1000',name:'Lane Surgeon',desc:'1,000 overtakes.',test:()=>L().passes>=1000,rt:2500,xp:2000},
 {id:'pass-10000',name:'Ten Thousand Cuts',desc:'10,000 overtakes.',test:()=>L().passes>=10000,rt:15000,xp:10000},
 {id:'close-50',name:'Paint Trader',desc:'50 close passes.',test:()=>L().nearMiss>=50,rt:750,xp:600},
 {id:'needle-threader',name:'Needle Threader',desc:'500 close or precision passes.',test:()=>L().nearMiss+L().exceptional>=500,rt:6000,xp:4000,wrap:true},
 {id:'precision-25',name:'Hair Width',desc:'25 precision passes.',test:()=>L().exceptional>=25,rt:1500,xp:1000},
 {id:'precision-250',name:'Pinpoint',desc:'250 precision passes.',test:()=>L().exceptional>=250,rt:8000,xp:5000},
 {id:'streak-10',name:'In The Zone',desc:'Reach a 10-car streak.',test:()=>L().bestStreak>=10,rt:300,xp:300},
 {id:'streak-25',name:'Flow State',desc:'Reach a 25-car streak.',test:()=>L().bestStreak>=25,rt:1000,xp:800},
 {id:'streak-50',name:'Untouchable',desc:'Reach a 50-car streak.',test:()=>L().bestStreak>=50,rt:4000,xp:2500},
 {id:'max-combo',name:'Max Combo',desc:'Reach the 10x multiplier (a 75-car streak).',test:()=>L().bestStreak>=75,rt:8000,xp:5000,wrap:true},
 {id:'streak-100',name:'Century',desc:'Reach a 100-car streak.',test:()=>L().bestStreak>=100,rt:15000,xp:8000},
 {id:'bank-10k',name:'Cash Out',desc:'Bank a 10,000-point combo.',test:()=>L().bestBank>=10000,rt:500,xp:500},
 {id:'bank-50k',name:'High Roller',desc:'Bank a 50,000-point combo.',test:()=>L().bestBank>=50000,rt:2500,xp:2000},
 {id:'bank-250k',name:'Whale',desc:'Bank a 250,000-point combo.',test:()=>L().bestBank>=250000,rt:12000,xp:6000},
 {id:'clean-run',name:'Clean Sheet',desc:'Bank 25,000 points in one run without contact.',test:(c)=>c?.cleanBank>=25000,rt:1500,xp:1000},
 {id:'clean-sweep',name:'Clean Sweep',desc:'Drive a traffic run of 5 minutes or more without a single contact.',test:()=>!!L().cleanSweep,rt:3000,xp:2000,wrap:true},
 {id:'speed-300',name:'Three Hundred',desc:'Reach 300 km/h.',test:()=>L().topSpeed>=300/3.6,rt:1000,xp:800},
 {id:'double-ton',name:'Double Ton',desc:'Reach 320 km/h (200 mph).',test:()=>L().topSpeed>=320/3.6,rt:2000,xp:1500,wrap:true},
 {id:'speed-350',name:'Terminal',desc:'Reach 350 km/h.',test:()=>L().topSpeed>=350/3.6,rt:4000,xp:2500},
 {id:'drift-10k',name:'Sideways',desc:'10,000 total drift points.',test:()=>L().driftPoints>=10000,rt:750,xp:600},
 {id:'drift-100k',name:'Smoke Show',desc:'100,000 total drift points.',test:()=>L().driftPoints>=100000,rt:5000,xp:3000},
 {id:'red-hot',name:'Red Hot',desc:'Make the brake rotors glow red-hot with repeated hard stops.',test:()=>!!L().redHot,rt:1500,xp:1000,wrap:true},
 {id:'km-100',name:'Road Trip',desc:'Drive 100 km.',test:()=>L().meters>=100000,rt:1000,xp:800},
 {id:'stargazer',name:'Stargazer',desc:'Drive 100 km at night.',test:()=>L().nightMeters>=100000,rt:4000,xp:3000,wrap:true},
 {id:'storm-chaser',name:'Storm Chaser',desc:'Drive 50 km in Storm weather.',test:()=>L().stormMeters>=50000,rt:4000,xp:3000,wrap:true},
 {id:'marathon',name:'Marathon',desc:'Drive 1,000 km in total.',test:()=>L().meters>=1000000,rt:8000,xp:6000,wrap:true},
 {id:'event-1',name:'Competitor',desc:'Finish an event.',test:()=>L().events>=1,rt:200,xp:200},
 {id:'event-gold',name:'Podium Top',desc:'Earn a gold medal.',test:()=>L().golds>=1,rt:750,xp:500},
 {id:'event-gold-25',name:'Gold Rush',desc:'Earn 25 gold medals.',test:()=>L().golds>=25,rt:6000,xp:4000},
 {id:'podium-sweep',name:'Podium Sweep',desc:'Win gold in every event type: traffic, drag, sprint, race, top speed, drift, checkpoint and endurance.',test:()=>EVENT_TYPES.every(t=>(L().goldTypes||[]).includes(t)),rt:15000,xp:8000,wrap:true},
 {id:'collector-5',name:'Fleet Owner',desc:'Customize 5 different cars.',test:()=>Object.keys(profile.cust).length>=5,rt:1000,xp:500},
 {id:'collector',name:'Collector',desc:'Own 25 different wraps.',test:()=>ownedWraps()>=25,rt:10000,xp:5000,wrap:true},
 {id:'mastery-5',name:'Specialist',desc:'Mastery level 5 on any car.',test:()=>Object.keys(profile.mastery).some(k=>masteryLevel(k)>=5),rt:3000,xp:2000},
 {id:'mastery-10',name:'Master Driver',desc:'Mastery level 10 on any car.',test:()=>Object.keys(profile.mastery).some(k=>masteryLevel(k)>=10),rt:20000,xp:10000},
 {id:'level-25',name:'Regular',desc:'Reach level 25.',test:()=>profile.level>=25||profile.prestige>0,rt:2500,xp:0},
 {id:'level-50',name:'Veteran',desc:'Reach level 50.',test:()=>profile.level>=50||profile.prestige>0,rt:7500,xp:0},
 {id:'level-100',name:'Redline Legend',desc:'Reach level 100.',test:()=>profile.level>=100||profile.prestige>0,rt:30000,xp:0},
 {id:'prestige-1',name:'Born Again',desc:'Prestige once.',test:()=>profile.prestige>=1,rt:0,xp:0},
 {id:'millionaire',name:'Quarter Millionaire',desc:'Earn 250,000 RT in total.',test:()=>(profile.earned||0)>=250000,rt:5000,xp:3000,wrap:true},
 {id:'spender',name:'Big Spender',desc:'Spend 100,000 RT.',test:()=>(profile.spent||0)>=100000,rt:5000,xp:2000}
]
// Every event type, for Podium Sweep (kept here so economy.js does not import events.js).
export const EVENT_TYPES=['traffic','drag','sprint','race','topspeed','drift','checkpoint','endurance']
// Wraps are owned once and fit every car (inventory id 'wrap:<id>').
export function ownedWraps(){return Object.keys(profile.inv).filter(k=>k.startsWith('wrap:')).length}
export function achievementUnlocked(id){return !!profile.ach[id]}
function checkAchievements(ctx){
 for(const a of ACHIEVEMENTS){
  if(profile.ach[a.id])continue
  let ok=false;try{ok=a.test(ctx)}catch{}
  if(ok){profile.ach[a.id]=Date.now();if(a.rt)earn(a.rt,'achievement');if(a.xp)addXP(a.xp,'achievement');tell('achievement',a)}
 }
}

// ---------- Daily and weekly challenges ----------
const day=()=>{const d=new Date();return Math.floor((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()))/864e5)}
const week=()=>Math.floor((day()+3)/7) // Monday-based weeks
function rng(seed){let s=seed>>>0||1;return ()=>(s=Math.imul(s^s>>>15,2246822507)^Math.imul(s^s>>>13,3266489909),(s>>>0)/4294967296)}
const DAILY=[
 {id:'passes',name:'Overtake {n} cars',stat:'passes',n:[40,60,80],rt:[300,400,500]},
 {id:'close',name:'Make {n} close or precision passes',stat:'close',n:[8,12,18],rt:[350,450,550]},
 {id:'precision',name:'Make {n} precision passes',stat:'precision',n:[3,5,8],rt:[400,500,650]},
 {id:'streak',name:'Reach a {n}-car streak',stat:'streak',max:true,n:[10,15,25],rt:[350,450,600]},
 {id:'bank',name:'Bank a {n}-point combo',stat:'bank',max:true,n:[3000,6000,12000],rt:[350,450,600]},
 {id:'km',name:'Drive {n} km',stat:'km',n:[10,15,25],rt:[300,400,550]},
 {id:'drift',name:'Score {n} drift points',stat:'drift',n:[1500,3000,5000],rt:[300,400,550]},
 {id:'event',name:'Finish {n} events',stat:'events',n:[1,2,3],rt:[350,500,650]},
 {id:'speed',name:'Reach {n} km/h',stat:'speed',max:true,n:[240,270,300],rt:[300,400,500]},
 {id:'car',name:'Drive {n} km in the {car}',stat:'carKm',n:[5,8,12],rt:[400,500,650],car:true}
]
const WEEKLY=[
 {id:'w-passes',name:'Overtake {n} cars',stat:'passes',n:[500,800],rt:[2500,3500]},
 {id:'w-gold',name:'Win {n} gold medals',stat:'golds',n:[5,10],rt:[3000,4000]},
 {id:'w-bank',name:'Bank {n} combo points in total',stat:'bankTotal',n:[100000,200000],rt:[2500,3500]},
 {id:'w-km',name:'Drive {n} km',stat:'km',n:[100,180],rt:[2500,3500]},
 {id:'w-precision',name:'Make {n} precision passes',stat:'precision',n:[40,70],rt:[3000,4000]},
 {id:'w-drift',name:'Score {n} drift points',stat:'drift',n:[25000,50000],rt:[2500,3500]},
 {id:'w-cars',name:'Finish events in {n} different cars',stat:'eventCars',n:[3,5],rt:[3000,4500],set:true}
]
let carNames=[]
export function setCarNames(list){carNames=list}
function roll(pool,seed,count){
 const r=rng(seed),bag=[...pool],out=[]
 while(out.length<count&&bag.length){
  const t=bag.splice(Math.floor(r()*bag.length),1)[0],tier=Math.floor(r()*t.n.length)
  const c={id:t.id,stat:t.stat,max:!!t.max,set:!!t.set,n:t.n[tier],rt:t.rt[tier],xp:t.rt[tier]*2,progress:0,done:false,claimed:false,seen:[]}
  if(t.car){const i=Math.floor(r()*Math.max(1,carNames.length));c.car=carNames[i]?.key||null;c.carName=carNames[i]?.label||'any car'}
  c.name=t.name.replace('{n}',c.n.toLocaleString('en-US')).replace('{car}',c.carName||'')
  out.push(c)
 }
 return out
}
export function challenges(){
 const ch=profile.chal,d=day(),w=week()
 if(ch.day!==d){ch.day=d;ch.daily=roll(DAILY,d*7919+13,3)}
 if(ch.week!==w){ch.week=w;ch.weekly=roll(WEEKLY,w*104729+7,3)}
 return {daily:ch.daily,weekly:ch.weekly,resetsIn:{daily:(d+1)*864e5-Date.now(),weekly:((w+1)*7-3)*864e5-Date.now()}}
}
function progressChallenges(kind,value,ctx={}){
 const {daily,weekly}=challenges()
 for(const c of [...daily,...weekly]){
  if(c.done||c.stat!==kind)continue
  if(kind==='carKm'&&c.car&&ctx.car!==c.car)continue
  if(c.set){if(ctx.id&&!c.seen.includes(ctx.id)){c.seen.push(ctx.id);c.progress=c.seen.length}}
  else if(c.max)c.progress=Math.max(c.progress,value)
  else c.progress+=value
  if(c.progress>=c.n){c.done=true;c.progress=c.n;tell('challenge',c)}
 }
}
export function claimChallenge(c){
 if(!c.done||c.claimed)return 0
 c.claimed=true;earn(c.rt,'challenge');addXP(c.xp,'challenge');commit();return c.rt
}

// ---------- Event results and records ----------
export function eventRecord(id,key){return profile.events[id+'@'+key]??={best:null,medal:0,runs:0}}

// ---------- Central tracker: every gameplay fact flows through here ----------
// kind: pass | bank | dropped | drift | distance | speed | run | event | install | purchase
export function track(kind,data={}){
 const key=data.car,lt=profile.lifetime
 switch(kind){
  case 'pass':{
   lt.passes++
   if(data.kind==='highSpeed')lt.highSpeed++;else if(data.kind==='veryHigh')lt.veryHigh++
   if(data.style==='nearMiss')lt.nearMiss++;else if(data.style==='exceptional')lt.exceptional++
   if(key){mastery(key).passes++;mxp(key,1)}
   progressChallenges('passes',1)
   if(data.style==='nearMiss'||data.style==='exceptional')progressChallenges('close',1)
   if(data.style==='exceptional')progressChallenges('precision',1)
   progressChallenges('streak',data.streak||0)
   if((data.streak||0)>lt.bestStreak)lt.bestStreak=data.streak
   if(key&&(data.streak||0)>mastery(key).streak){
    const m=mastery(key),old=m.streak;m.streak=data.streak
    for(const [s,x] of [[10,60],[25,150],[50,300],[100,600]])if(old<s&&data.streak>=s)mxp(key,x)
   }
   break}
  case 'bank':{
   // points = combo bonus banked now; base = protected pass points of the combo.
   const pts=(data.points||0)+(data.base||0)
   lt.banked+=pts;lt.bestBank=Math.max(lt.bestBank,pts)
   progressChallenges('bank',pts);progressChallenges('bankTotal',pts)
   const rt=Math.max(REWARD.bankMin,Math.floor(pts/REWARD.bankDiv))
   grant(rt,'bank',pts*REWARD.xpPerPoint)
   if(key)mxp(key,Math.floor(pts/250))
   checkAchievements(data.ctx);save();return rt}
  case 'dropped':{
   // The bonus pool is lost; the base points were already banked and still pay.
   lt.dropped+=data.points||0
   const base=data.base||0
   if(base){lt.banked+=base;progressChallenges('bankTotal',base);grant(Math.floor(base/REWARD.bankDiv),'bank',base*REWARD.xpPerPoint);if(key)mxp(key,Math.floor(base/250))}
   break}
  case 'drift':{
   const pts=data.points||0
   lt.drifts++;lt.driftPoints+=pts
   progressChallenges('drift',pts)
   const rt=Math.floor(pts/REWARD.driftDiv)
   grant(rt,'drift',pts*REWARD.xpPerPoint)
   if(key){mastery(key).drift+=pts;mxp(key,Math.floor(pts/60))}
   checkAchievements();return rt}
  case 'distance':{
   const km=(data.meters||0)/1000
   if(!(km>0))break
   lt.meters+=data.meters
   if(data.night)lt.nightMeters=(lt.nightMeters||0)+data.meters
   if(data.storm)lt.stormMeters=(lt.stormMeters||0)+data.meters
   progressChallenges('km',km);progressChallenges('carKm',km,{car:key})
   if(key){mastery(key).km+=km;mxp(key,km*20)}
   grant(km*REWARD.perKm,'distance',km*REWARD.xpPerKm)
   break}
  case 'speed':{
   const v=data.speed||0
   if(v>lt.topSpeed)lt.topSpeed=v
   progressChallenges('speed',Math.round(v*3.6))
   if(key&&data.spec){
    const m=mastery(key),old=m.top,top=data.spec.top/3.6
    if(v>old){m.top=v;for(const [f,x] of [[.8,100],[.9,200],[.97,350]])if(old<top*f&&v>=top*f)mxp(key,x)}
   }
   break}
  case 'event':{
   lt.events++;if(data.medal>=3)lt.golds++;if(data.win)lt.wins++
   if(data.medal>=3&&data.type){lt.goldTypes??=[];if(!lt.goldTypes.includes(data.type))lt.goldTypes.push(data.type)}
   progressChallenges('events',1);progressChallenges('eventCars',1,{id:key})
   if(data.medal>=3)progressChallenges('golds',1)
   if(key){const m=mastery(key);m.events++;if(data.win)m.wins++;mxp(key,[0,60,120,200,300][data.medal||0]+(data.win?150:0))}
   break}
  case 'install':if(key){const m=mastery(key);if(!m.parts)m.parts=[];if(!m.parts.includes(data.id)){m.parts.push(data.id);m.upgrades++;mxp(key,25)}}break
  case 'heat':if(data.value>.8&&!lt.redHot)lt.redHot=Date.now();break
  case 'run':{
   lt.runs++
   if(data.clean&&data.time>=300&&!data.total)lt.cleanSweep=lt.cleanSweep||Date.now()
   if(data.pb){lt.pbs++;grant(REWARD.pb,'pb',500)}
   if(data.time>=120&&!data.total)grant(REWARD.runBonus,'run',100)
   break}
 }
 checkAchievements(data.ctx)
 save()
}

// ---------- Purchases and ownership ----------
// Returns true when bought (or already owned). key = car for per-car items.
export function buy(id,price,key,meta={}){
 if(owns(id,key))return true
 if(meta.gate&&!unlocked(meta.gate))return false
 if(!spend(price))return false
 grantItem(id,key);tell('purchase',{id,price,key,name:meta.name,rarity:meta.rarity||rarityOf(price)})
 checkAchievements();commit();return true
}
export function charge(price,why){if(!price)return true;const ok=spend(price);if(ok)tell('charge',{price,why});return ok}

// ---------- Builds: several saved setups per car ----------
export function builds(key){
 const b=profile.builds[key]??={active:0,list:[]}
 if(!b.list.length)b.list.push({name:'Build 1',cust:structuredClone(profile.cust[key]||null),parts:structuredClone(parts(key))})
 return b
}
export function saveBuild(key){const b=builds(key);b.list[b.active]={...b.list[b.active],cust:structuredClone(profile.cust[key]||null),parts:structuredClone(parts(key))};commit()}
export function newBuild(key,name){
 const b=builds(key);if(b.list.length>=6)return false
 saveBuild(key);b.list.push({name:name||'Build '+(b.list.length+1),cust:structuredClone(profile.cust[key]||null),parts:structuredClone(parts(key))});b.active=b.list.length-1;commit();return true
}
export function useBuild(key,i){
 const b=builds(key);if(!b.list[i])return false
 saveBuild(key);b.active=i
 const x=b.list[i]
 // Owned items reinstall for free; anything no longer owned is skipped.
 if(x.cust)profile.cust[key]=structuredClone(x.cust);else delete profile.cust[key]
 const fitted={};for(const [cat,id] of Object.entries(x.parts||{}))if(owns(id,key))fitted[cat]=id
 profile.parts[key]=fitted;commit();return true
}
export function renameBuild(key,i,name){const b=builds(key);if(b.list[i]){b.list[i].name=String(name).slice(0,24);commit()}}
export function deleteBuild(key,i){const b=builds(key);if(b.list.length<2)return false;b.list.splice(i,1);b.active=Math.min(b.active,b.list.length-1);useBuild(key,b.active);return true}

export function rarityInfo(r){return RARITY_BY[r]||RARITY_BY.common}
export {checkAchievements}

// ---------- Run tracker: maps a Drive's events onto the economy ----------
// Used by main.js and by Tests/balance-sim.mjs so both follow the same rules.
// env(): optional probe {night,storm,heat} read every tick (main.js supplies it).
export function runTracker(spec,env=()=>({}),opts={}){
 const key=spec.key,traffic=opts.traffic!==false,start=profile.earned,xp0=totalXPFor(profile.level)+profile.xp
 let lastM=0,peak=0,clean=true,cleanBank=0
 return {
  get rt(){return profile.earned-start},
  get xp(){return totalXPFor(profile.level)+profile.xp-xp0},
  emit(kind,v){
   if(kind==='earned'){
    if(v[5]==='drift')track('drift',{points:v[0],car:key})
    else{const x=v[6]||{};track('pass',{car:key,style:x.style,kind:x.kind,streak:x.streak})}
   }else if(kind==='bank'){
    if(clean)cleanBank+=v[0]+(v[3]||0)
    track('bank',{points:v[0],base:v[3]||0,car:key,ctx:{cleanBank}})
   }else if(kind==='dropped'){track('dropped',{points:v[0],base:v[3]||0,car:key});clean=false;cleanBank=0}
   else if(kind==='crash'||kind==='total'){clean=false;cleanBank=0}
  },
  tick(d){
   const m=d.meters-lastM,e=env()||{}
   if(m>=200){lastM=d.meters;track('distance',{meters:m,car:key,night:!!e.night,storm:!!e.storm})}
   if(e.heat>.8)track('heat',{value:e.heat,car:key})
   if(d.peak>peak+.4){peak=d.peak;track('speed',{speed:peak,car:key,spec})}
  },
  end(d,pb=false){
   if(!d.total&&d.pool>0)d.bank('end')
   const m=d.meters-lastM,e=env()||{};if(m>1){lastM=d.meters;track('distance',{meters:m,car:key,night:!!e.night,storm:!!e.storm})}
   track('run',{time:d.time,total:!!d.total,pb,car:key,clean:clean&&traffic})
  }
 }
}
