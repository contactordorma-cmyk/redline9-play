// Redline Nine — Phase 3 main menu: navigation (Drive, Garage, Events, Vehicle Collection, Customize,
// Progression, Settings), the player card (level, XP, Redline Tokens), featured challenges, a log of
// recent unlocks, the Vehicle Collection screen and the Drive setup screen (route, conditions, traffic).
// Everything reads the live profile; nothing here grants or removes progress except claiming a finished
// challenge, which is the same call Career uses.
import {specs} from './power.js?v=10'
import {profile,commit,onChange} from './profile.js?v=9'
import {challenges,claimChallenge,levelProgress,masteryLevel,masteryProgress,onEconomy,ACHIEVEMENTS} from './economy.js?v=1'
import {book,fmt,speed} from './garage.js?v=13'
import {CONDITIONS,conditionOf} from './atmos.js?v=3'
const $=id=>document.getElementById(id)
const ESC=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const ago=t=>{const s=(Date.now()-t)/1000;return s<90?'just now':s<5400?Math.round(s/60)+' min ago':s<129600?Math.round(s/3600)+' h ago':Math.round(s/86400)+' d ago'}
const left=ms=>{const h=Math.max(0,ms)/36e5;return h<1?Math.max(1,Math.round(h*60))+' min':h<48?Math.round(h)+' h':Math.round(h/24)+' days'}
const KIND={level:'LEVEL UP',unlock:'UNLOCKED',ach:'ACHIEVEMENT',mastery:'MASTERY',buy:'PURCHASED',chal:'CHALLENGE',prestige:'PRESTIGE'}

// ---------- recent unlocks: a short rolling log kept in the save ----------
function recent(){if(!Array.isArray(profile.recent))profile.recent=[];return profile.recent}
function note(k,t,s=''){
 const list=recent();list.unshift({k,t:String(t).slice(0,60),s:String(s).slice(0,80),at:Date.now()});list.length=Math.min(list.length,12)
 commit()
}
// Older saves start with their unlocked achievements, newest first.
function seed(){
 const list=recent();if(list.length||!profile.ach)return
 const got=ACHIEVEMENTS.filter(a=>profile.ach[a.id]).sort((a,b)=>profile.ach[b.id]-profile.ach[a.id]).slice(0,4)
 for(const a of got.reverse())list.unshift({k:'ach',t:a.name,s:a.desc,at:profile.ach[a.id]})
}

export function initMenu(ctx){
 const {setting,pick,startRun,openWorkshop,openCareer,openSettings,setSky,refresh}=ctx
 seed()
 onEconomy((kind,d)=>{
  if(kind==='level'){note('level','Level '+d.level,'+'+fmt(d.rt)+' RT');for(const u of d.unlocks||[])note('unlock',u.name,'Level '+d.level+' reward')}
  else if(kind==='achievement')note('ach',d.name,d.desc)
  else if(kind==='mastery')note('mastery',d.reward?.name||'Mastery reward',(specs.find(s=>s.key===d.key)?.label||'')+' · mastery '+d.level)
  else if(kind==='purchase')note('buy',d.name||d.id,(d.key?(specs.find(s=>s.key===d.key)?.label||'')+' · ':'')+fmt(d.price)+' RT')
  else if(kind==='challenge')note('chal',d.name,'Complete · claim '+fmt(d.rt)+' RT')
  else if(kind==='prestige')note('prestige','Prestige '+d.prestige,'+'+fmt(d.rt)+' RT')
  else return
  side()
 })

 // ---------- navigation ----------
 const nav=$('mainNav')
 const go={
  drive:()=>openDrive(),
  collection:()=>openCollection(),
  custom:()=>openWorkshop('paint'),
  progress:()=>openCareer('mastery')
 }
 $('navDrive').onclick=go.drive;$('navCollection').onclick=go.collection;$('navCustom').onclick=go.custom;$('navProgress').onclick=go.progress
 $('wallet').onclick=()=>openCareer('profile')
 // arrow keys move along the bar
 nav.addEventListener('keydown',e=>{
  if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return
  const b=[...nav.querySelectorAll('button')],i=b.indexOf(document.activeElement);if(i<0)return
  e.preventDefault();e.stopPropagation();b[(i+(e.key==='ArrowRight'?1:b.length-1))%b.length].focus()
 })

 // ---------- player card ----------
 function card(){
  const L=levelProgress(),w=$('wallet');if(!w)return
  const C=2*Math.PI*17,off=(C*(1-Math.max(0,Math.min(1,L.frac||0)))).toFixed(1)
  w.innerHTML='<span class="pc-ring"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><circle class="on" cx="20" cy="20" r="17" stroke-dasharray="'+C.toFixed(1)+'" stroke-dashoffset="'+off+'"/></svg><b>'+L.level+'</b></span>'+
   '<span class="pc-t"><em>'+(profile.prestige?'PRESTIGE '+profile.prestige+' · ':'')+'LEVEL '+L.level+'</em><small>'+(L.level>=100?'MAX LEVEL':fmt(L.xp)+' / '+fmt(L.need)+' XP')+'</small></span>'+
   '<span class="pc-rt"><b>'+fmt(profile.rt)+'</b><small>RT</small></span>'
  w.setAttribute('aria-label','Level '+L.level+', '+fmt(profile.rt)+' Redline Tokens. Open progression.')
 }

 // ---------- side column: featured challenges and recent unlocks ----------
 function side(){
  card()
  const box=$('msChal'),ul=$('msUnl');if(!box)return
  const C=challenges(),all=[...C.daily.map(c=>({...c,_l:'DAILY',ref:c})),...C.weekly.map(c=>({...c,_l:'WEEKLY',ref:c}))]
  const rank=c=>c.done&&!c.claimed?0:!c.done?1+(1-c.progress/c.n):3
  const feat=all.sort((a,b)=>rank(a)-rank(b)).slice(0,3)
  $('msReset').textContent='Daily resets in '+left(C.resetsIn.daily)
  box.innerHTML=feat.map((c,i)=>{
   const p=Math.min(1,c.progress/c.n)
   return '<div class="ms-ch'+(c.claimed?' claimed':c.done?' done':'')+'"><div class="ms-row"><small>'+c._l+'</small><b>+'+fmt(c.rt)+' RT</b></div><p>'+ESC(c.name)+'</p>'+
    '<div class="ms-bar"><i style="width:'+(p*100).toFixed(1)+'%"></i></div><div class="ms-row"><small>'+(c.claimed?'Claimed':c.done?'Complete':fmt(c.progress)+' / '+fmt(c.n))+'</small>'+
    (c.done&&!c.claimed?'<button class="ms-claim" data-i="'+i+'">Claim</button>':'')+'</div></div>'
  }).join('')||'<p class="ms-empty">New challenges arrive daily.</p>'
  box.querySelectorAll('.ms-claim').forEach(b=>b.onclick=()=>{const c=feat[+b.dataset.i].ref,rt=claimChallenge(c);if(rt)ctx.toast?.({tag:'CHALLENGE CLAIMED',title:'+'+fmt(rt)+' RT',body:c.name,rarity:'uncommon'});side()})
  const list=recent().slice().sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,4)
  ul.innerHTML=list.length?list.map(r=>'<div class="ms-u k-'+r.k+'"><i></i><div><small>'+(KIND[r.k]||'UNLOCKED')+' · '+ago(r.at)+'</small><b>'+ESC(r.t)+'</b>'+(r.s?'<span>'+ESC(r.s)+'</span>':'')+'</div></div>').join('')
   :'<p class="ms-empty">Drive, bank combos and finish events to unlock parts, wraps and rewards.</p>'
 }
 onChange(side)

 // ---------- Vehicle Collection ----------
 const col=$('collection')
 function openCollection(){
  const all=book.best[specs.length]
  $('colGrid').innerHTML=specs.map((p,i)=>{
   const m=masteryLevel(p.key),mp=masteryProgress(p.key),best=book.best[i]||[0,0]
   const frac=Math.max(0,Math.min(1,mp?.frac??0))
   return '<article class="col-card'+(i===setting.car?' sel':'')+'" data-i="'+i+'">'+
    '<button class="col-pick" data-i="'+i+'" aria-label="Select '+ESC(p.label)+'"><img src="'+p.key+'/a4.webp?v=10" alt="" loading="lazy"><span class="col-no">'+String(i+1).padStart(2,'0')+'</span>'+(i===setting.car?'<span class="col-tag">SELECTED</span>':'')+'</button>'+
    '<div class="col-body"><small>'+ESC(p.badge)+'</small><h3>'+ESC(p.label)+'</h3><p>'+ESC(p.tag)+' · '+ESC(p.drive)+'</p>'+
    '<div class="col-stats"><span><b>'+p.hp+'</b>HP</span><span><b>'+p.sprint+'s</b>0–100</span><span><b>'+Math.round(p.top*(setting.metric?1:.621371))+'</b>'+(setting.metric?'KM/H':'MPH')+'</span></div>'+
    '<div class="col-m"><span>MASTERY '+m+'/10</span><i><b style="width:'+(m>=10?100:frac*100).toFixed(1)+'%"></b></i></div>'+
    '<div class="col-best">BEST <b>'+fmt(best[0])+'</b> PTS · TOP <b>'+speed(best[1]||0,setting)+'</b></div>'+
    '<div class="col-act"><button class="col-drive" data-i="'+i+'">Select</button><button class="col-gar" data-i="'+i+'">Garage</button></div></div></article>'
  }).join('')
  $('colSub').textContent=specs.length+' vehicles · overall best '+fmt(all[0])+' pts · top speed '+speed(all[1]||0,setting)
  col.querySelectorAll('.col-pick,.col-drive').forEach(b=>b.onclick=()=>{pick(+b.dataset.i);col.close();refresh?.()})
  col.querySelectorAll('.col-gar').forEach(b=>b.onclick=()=>{pick(+b.dataset.i);col.close();openWorkshop()})
  col.showModal();col.querySelector('.col-card.sel .col-pick')?.focus()
 }
 col.querySelector('[data-close]').onclick=()=>col.close()

 // ---------- Drive setup ----------
 const dp=$('drivePanel')
 const ROUTES=[['Alpine Pass','Mountain switchbacks, tunnels and a summit highway.','mtn'],['Bay City','Downtown grid, elevated freeway and the harbour bridge.','tower'],['Free Roam','Open city streets: explore, drift and find your own lines.','map']]
 function openDrive(){
  const cur=+(document.querySelector('.route[aria-pressed=true]')?.dataset.track??0)
  $('dpRoutes').innerHTML=ROUTES.map(([n,d],i)=>'<button class="dp-route'+(i===cur?' on':'')+'" data-r="'+i+'" aria-pressed="'+(i===cur)+'"><b>'+n+'</b><span>'+d+'</span></button>').join('')
  const sky=conditionOf(setting)
  $('dpCond').innerHTML=CONDITIONS.map((c,i)=>'<button class="dp-c'+(i===sky?' on':'')+'" data-c="'+i+'" aria-pressed="'+(i===sky)+'">'+ESC(c.name)+'</button>').join('')
  $('dpTraffic').innerHTML=['Light','Normal','Heavy'].map((n,i)=>'<button data-t="'+i+'" class="'+(setting.density===i?'on':'')+'" aria-pressed="'+(setting.density===i)+'">'+n+'</button>').join('')
  $('dpTrans').innerHTML=[['Automatic',true],['Manual',false]].map(([n,v])=>'<button data-a="'+v+'" class="'+(!!setting.automatic===v?'on':'')+'" aria-pressed="'+(!!setting.automatic===v)+'">'+n+'</button>').join('')
  $('dpCar').textContent=specs[setting.car].label
  if(!dp.open)dp.showModal()
 }
 dp.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return
  if(b.dataset.r!=null){document.querySelector('.route[data-track="'+b.dataset.r+'"]')?.click();openDrive()}
  else if(b.dataset.c!=null){setSky(+b.dataset.c);openDrive()}
  else if(b.dataset.t!=null){setting.density=+b.dataset.t;ctx.settings();openDrive()}
  else if(b.dataset.a!=null){setting.automatic=b.dataset.a==='true';ctx.settings();openDrive()}
  else if(b.id==='dpGo'){dp.close();startRun()}
  else if(b.id==='dpCarBtn'){dp.close();openCollection()}
  else if(b.hasAttribute('data-close'))dp.close()
 })
 side()
 return {side,openCollection,openDrive}
}
