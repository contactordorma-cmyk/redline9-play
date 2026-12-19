// Career & Events: events browser with difficulty tiers and medals, daily and
// weekly challenges, per-car mastery, achievements, level roadmap and prestige,
// and save management (export / import / backups / reset).
import {profile,commit,exportSave,importSave,resetSave,saveInfo} from './profile.js?v=9'
import {levelProgress,challenges,claimChallenge,mastery,masteryProgress,masteryRewards,MASTERY_STEPS,ACHIEVEMENTS,eventRecord,unlocked,gateLevel,canPrestige,prestige,xpToNext} from './economy.js?v=1'
import {EVENTS,DIFFICULTY,MEDALS,targets,format,reward,eventFits} from './events.js?v=1'
import {GATES} from './catalog.js?v=1'
import {celebrateUnlock} from './hud-combo.js?v=1'
const fmt=n=>Math.floor(n).toLocaleString('en-US')
const ESC=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
const TYPE={traffic:'Traffic run',drag:'Drag',sprint:'Time trial',race:'Street race',topspeed:'Top speed',drift:'Drift',checkpoint:'Checkpoint',endurance:'Endurance'}
const ICON={traffic:'M3 17h18M6 13h3m6 0h3M8 9h8',drag:'M4 20V4m0 1h12l-2 4 2 4H4',sprint:'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',race:'M4 21V4h9l1 2h6v8h-7l-1-2H4',topspeed:'M4 16a8 8 0 1 1 16 0M12 16l4-6',drift:'M4 18c6 0 4-12 16-12M4 12c3 0 3-4 7-4',checkpoint:'M5 21V4l7 3 7-3v11l-7 3-7-3',endurance:'M12 6v6l4 2M5 3l3 3M19 3l-3 3M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16'}
const icon=t=>'<svg viewBox="0 0 24 24"><path d="'+ICON[t]+'"/></svg>'
const left=ms=>{ms=Math.max(0,ms);const h=Math.floor(ms/36e5),m=Math.floor(ms%36e5/6e4);return h>=24?Math.floor(h/24)+'d '+(h%24)+'h':h+'h '+m+'m'}

export class Career{
 constructor({specs,onEvent,car}){
  this.specs=specs;this.onEvent=onEvent;this.car=car;this.tab='events';this.diff=0;this.filter='all'
  const el=this.el=document.createElement('dialog');el.id='career';el.setAttribute('aria-label','Career and events')
  el.innerHTML='<div class="cr-head"><div><span class="overline">CAREER</span><h2>Career &amp; Events</h2></div><div class="cr-level" id="crLevel"></div><button class="round" id="crClose" aria-label="Close"><svg><use href="#close"/></svg></button></div>'+
   '<nav class="cr-tabs" id="crTabs">'+[['events','Events'],['challenges','Challenges'],['mastery','Mastery'],['achievements','Achievements'],['profile','Profile'],['save','Save data']].map(([k,n])=>'<button data-tab="'+k+'">'+n+'</button>').join('')+'</nav><div class="cr-body" id="crBody"></div>'
  document.body.append(el)
  el.querySelector('#crClose').onclick=()=>this.close()
  el.oncancel=e=>{e.preventDefault();this.close()}
  el.querySelectorAll('#crTabs button').forEach(b=>b.onclick=()=>{this.tab=b.dataset.tab;this.render()})
 }
 open(onClose){this.onClose=onClose;this.el.showModal();this.render()}
 close(){this.el.close();this.onClose?.()}
 head(){
  const L=levelProgress()
  this.el.querySelector('#crLevel').innerHTML='<div class="lvring" style="--p:'+(L.frac*100).toFixed(1)+'%"><b>'+L.level+'</b></div><div><small>'+(profile.prestige?'PRESTIGE '+profile.prestige+' · ':'')+'LEVEL '+L.level+'</small><strong>'+fmt(profile.rt)+' RT</strong><span>'+(L.level>=100?'MAX LEVEL':fmt(L.xp)+' / '+fmt(L.need)+' XP')+'</span></div>'
 }
 render(){
  this.head()
  this.el.querySelectorAll('#crTabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===this.tab))
  const B=this.el.querySelector('#crBody')
  B.innerHTML=this[this.tab]();B.scrollTop=0
  this.bind(B)
 }
 // ---------- Events ----------
 events(){
  const car=this.specs[this.car()],D=DIFFICULTY,pro=unlocked('proEvents')
  let h='<div class="cr-bar"><div class="seg" role="group" aria-label="Difficulty">'+D.map((d,i)=>{const lock=d.gate&&!unlocked(d.gate);return '<button data-diff="'+i+'" aria-pressed="'+(this.diff===i)+'" '+(lock?'disabled title="Unlocks at level '+gateLevel(d.gate)+'"':'')+'>'+d.name+(lock?' · LV '+gateLevel(d.gate):'')+'</button>'}).join('')+'</div>'
  h+='<div class="seg">'+[['all','All'],['car','Vehicle challenges']].map(([k,n])=>'<button data-filter="'+k+'" aria-pressed="'+(this.filter===k)+'">'+n+'</button>').join('')+'</div><span class="cr-note">Driving the <b>'+ESC(car.label)+'</b>. Targets scale from each car\'s stock physics; upgrades make medals easier.</span></div>'
  h+='<div class="ev-grid">'
  for(const e of EVENTS){
   if(this.filter==='car'?!e.car:false)continue
   const s=e.car?this.specs.find(x=>x.key===e.car):car,lockLv=e.gate&&!unlocked(e.gate)
   const t=e.type==='race'?null:targets(e,s,this.diff),rec=eventRecord(e.id+':'+this.diff,s.key)
   const medals=[0,1,2,3].map(i=>eventRecord(e.id+':'+i,s.key).medal)
   const r=reward(e,this.diff,3,rec.medal<3)
   h+='<article class="ev t-'+e.type+(e.car?' vc':'')+(lockLv?' locked':'')+'">'+
    '<header>'+icon(e.type)+'<div><small>'+TYPE[e.type]+(e.car?' · '+ESC(s.label):'')+'</small><b>'+ESC(e.name)+'</b></div><span class="medals">'+medals.map((m,i)=>'<i class="m'+m+'" title="'+D[i].name+': '+MEDALS[m]+'"></i>').join('')+'</span></header>'+
    '<p>'+ESC(e.blurb)+'</p>'+
    '<div class="tg">'+(t?['Bronze','Silver','Gold'].map((n,i)=>'<span class="m'+(i+1)+'"><small>'+n+'</small>'+format(e,t[i])+'</span>').join(''):'<span class="m3"><small>Gold</small>Beat the rival</span><span class="m2"><small>Silver</small>Within 2 s</span><span class="m1"><small>Bronze</small>Within 6 s</span>')+'</div>'+
    '<footer><span>Best <b>'+format(e,rec.best)+'</b></span><span class="rw">Gold +'+fmt(r.rt)+' RT'+(rec.medal<3?' <em>first gold ×3</em>':'')+'</span>'+
    (lockLv?'<button disabled>Level '+gateLevel(e.gate)+'</button>':'<button class="primary" data-event="'+e.id+'">'+(e.car&&e.car!==car.key?'Switch car & start':'Start')+'</button>')+'</footer></article>'
  }
  return h+'</div>'
 }
 // ---------- Challenges ----------
 challenges(){
  const C=challenges()
  const card=c=>'<article class="ch'+(c.done?' done':'')+(c.claimed?' claimed':'')+'"><b>'+ESC(c.name)+'</b><div class="pbar"><i style="width:'+Math.min(100,c.progress/c.n*100).toFixed(1)+'%"></i></div><div class="ch-f"><span>'+fmt(Math.min(c.progress,c.n))+' / '+fmt(c.n)+'</span><span class="rw">+'+fmt(c.rt)+' RT · +'+fmt(c.xp)+' XP</span>'+(c.claimed?'<span class="ok">Claimed</span>':c.done?'<button class="primary" data-claim="'+c.id+'">Claim</button>':'')+'</div></article>'
  return '<h3>Daily <small>resets in '+left(C.resetsIn.daily)+'</small></h3><div class="ch-grid">'+C.daily.map(card).join('')+'</div>'+
   '<h3>Weekly <small>resets in '+left(C.resetsIn.weekly)+'</small></h3><div class="ch-grid">'+C.weekly.map(card).join('')+'</div>'+
   '<p class="hint">Challenges track everything you do on the road and in events. Rewards are claimed here.</p>'
 }
 // ---------- Mastery ----------
 mastery(){
  let h='<div class="ms-grid">'
  for(const s of this.specs){
   const m=mastery(s.key),p=masteryProgress(s.key),rw=masteryRewards(s.key,s.label)
   h+='<article class="ms"><header><div class="lvring" style="--p:'+(p.frac*100).toFixed(1)+'%"><b>'+p.level+'</b></div><div><small>'+ESC(s.badge)+'</small><b>'+ESC(s.label)+'</b><span>'+(p.next?fmt(p.xp)+' / '+fmt(p.next)+' mastery XP':'MASTERED')+'</span></div></header>'+
    '<div class="ms-stats">'+[['km',(m.km||0).toFixed(1)],['passes',fmt(m.passes)],['wins',m.wins],['top',Math.round((m.top||0)*3.6)+' km/h'],['streak',m.streak],['drift',fmt(m.drift)],['parts',m.upgrades]].map(([a,b])=>'<span><small>'+a+'</small>'+b+'</span>').join('')+'</div>'+
    '<ol class="ms-track">'+rw.map(r=>'<li class="'+(p.level>=r.level?'got':'')+'" title="Mastery '+r.level+': '+ESC(r.name)+' · +'+fmt(r.rt)+' RT"><b>'+r.level+'</b></li>').join('')+'</ol>'+
    '<p class="ms-next">'+(p.level<10?'Next: '+ESC(rw[p.level].name):'All car-exclusive rewards unlocked')+'</p></article>'
  }
  return h+'</div><p class="hint">Mastery grows with distance, passes, streaks, top speed, drift, event medals and the parts you install on that car. Each level unlocks a car-exclusive cosmetic.</p>'
 }
 // ---------- Achievements ----------
 achievements(){
  const got=ACHIEVEMENTS.filter(a=>profile.ach[a.id]).length
  return '<h3>'+got+' / '+ACHIEVEMENTS.length+' unlocked</h3><div class="ac-grid">'+ACHIEVEMENTS.map(a=>{const ok=!!profile.ach[a.id]
   return '<article class="ac'+(ok?' got':'')+'"><b>'+ESC(a.name)+'</b><p>'+ESC(a.desc)+'</p><span class="rw">'+(a.rt?'+'+fmt(a.rt)+' RT':'')+(a.xp?' · +'+fmt(a.xp)+' XP':'')+(a.unlock?' · <em>unlocks '+ESC(a.unlock.replace('wrap:','').replace(/-/g,' '))+' wrap</em>':'')+'</span>'+(ok?'<i>'+new Date(profile.ach[a.id]).toLocaleDateString()+'</i>':'')+'</article>'}).join('')+'</div>'
 }
 // ---------- Profile ----------
 profile(){
  const L=levelProgress(),lt=profile.lifetime
  let h='<div class="pf-top"><div class="lvring big" style="--p:'+(L.frac*100).toFixed(1)+'%"><b>'+L.level+'</b><small>LEVEL</small></div><div class="pf-nums">'+
   [['Redline Tokens',fmt(profile.rt)],['Earned (lifetime)',fmt(profile.earned)],['Spent',fmt(profile.spent||0)],['Prestige',profile.prestige]].map(([a,b])=>'<div><small>'+a+'</small><b>'+b+'</b></div>').join('')+'</div>'+
   (canPrestige()?'<button class="primary" id="crPrestige">Prestige now</button>':'<p class="hint">Prestige unlocks at level 100: your level resets, everything you own stays, you earn a prestige badge, a token bonus and Prestige-rarity items.</p>')+'</div>'
  h+='<h3>Unlock roadmap</h3><ol class="roadmap">'+Object.entries(GATES).map(([id,g])=>'<li class="'+(unlocked(id)?'got':'')+'"><b>LV '+g.level+'</b><span>'+ESC(g.name)+'</span></li>').join('')+'</ol>'
  h+='<h3>Lifetime</h3><div class="career">'+[['Passes',fmt(lt.passes)],['High-speed',fmt(lt.highSpeed)],['Very high-speed',fmt(lt.veryHigh)],['Close passes',fmt(lt.nearMiss)],['Precision passes',fmt(lt.exceptional)],['Best streak',fmt(lt.bestStreak)],['Best combo banked',fmt(lt.bestBank)],['Combo points banked',fmt(lt.banked)],['Combo points lost',fmt(lt.dropped)],['Distance',(lt.meters/1000).toFixed(1)+' km'],['Top speed',Math.round(lt.topSpeed*3.6)+' km/h'],['Drifts',fmt(lt.drifts)],['Events',fmt(lt.events)],['Gold medals',fmt(lt.golds)],['Runs',fmt(lt.runs)],['Personal bests',fmt(lt.pbs)],['Crashes',fmt(lt.crashes)]].map(([a,b])=>'<div><span>'+a+'</span><b>'+b+'</b></div>').join('')+'</div>'
  return h
 }
 // ---------- Save data ----------
 save(){
  const t=profile.saved?new Date(profile.saved).toLocaleString():'not yet'
  return '<div class="sv"><p>Progress saves automatically in this browser after every change, with a checksum and three rotating backups. A damaged save restores from the newest valid backup.</p>'+
   '<div class="career"><div><span>Last saved</span><b>'+ESC(t)+'</b></div><div><span>Saves written</span><b>'+fmt(profile.saves||0)+'</b></div><div><span>Loaded from</span><b>'+ESC({main:'Main save',new:'New profile'}[saveInfo.loadedFrom]||saveInfo.loadedFrom||'Main save')+'</b></div><div><span>Status</span><b>'+(saveInfo.lastError?'Error: '+ESC(saveInfo.lastError):'OK')+'</b></div></div>'+
   '<div class="sv-actions"><button class="primary" id="svExport">Export save file</button><label class="btn">Import save file<input type="file" id="svImport" accept=".json,application/json" hidden></label><button id="svCopy">Copy save to clipboard</button></div>'+
   '<details><summary>Reset progress</summary><p>This erases levels, tokens, ownership and mastery in this browser. A backup of the current save is kept first.</p><button class="danger" id="svReset">Reset all progress</button></details>'+
   '<p class="hint" id="svMsg"></p></div>'
 }
 bind(B){
  B.querySelectorAll('[data-diff]').forEach(b=>b.onclick=()=>{this.diff=+b.dataset.diff;this.render()})
  B.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{this.filter=b.dataset.filter;this.render()})
  B.querySelectorAll('[data-event]').forEach(b=>b.onclick=()=>this.onEvent(b.dataset.event,this.diff))
  B.querySelectorAll('[data-claim]').forEach(b=>b.onclick=()=>{
   const C=challenges(),c=[...C.daily,...C.weekly].find(x=>x.id===b.dataset.claim&&x.done&&!x.claimed)
   if(c){const rt=claimChallenge(c);celebrateUnlock({title:'+'+fmt(rt)+' RT',sub:'CHALLENGE CLAIMED',rarity:'rare',note:c.name})}
   this.render()
  })
  const pr=B.querySelector('#crPrestige');if(pr)pr.onclick=()=>{if(confirm('Prestige now? Your level returns to 1. Everything you own is kept.')){prestige();this.render()}}
  const msg=t=>{const m=B.querySelector('#svMsg');if(m)m.textContent=t}
  const ex=B.querySelector('#svExport');if(ex)ex.onclick=()=>{
   const blob=new Blob([exportSave()],{type:'application/json'}),a=document.createElement('a')
   a.href=URL.createObjectURL(blob);a.download='redline9-save-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);msg('Save file downloaded.')}
  const cp=B.querySelector('#svCopy');if(cp)cp.onclick=async()=>{try{await navigator.clipboard.writeText(exportSave());msg('Save copied to the clipboard.')}catch{msg('Clipboard is not available here; use Export instead.')}}
  const im=B.querySelector('#svImport');if(im)im.onchange=async()=>{const f=im.files[0];if(!f)return;const ok=importSave(await f.text());msg(ok?'Save imported. Your previous save was kept as a backup.':'That file is not a valid Redline save.');if(ok)this.render()}
  const rs=B.querySelector('#svReset');if(rs)rs.onclick=()=>{if(confirm('Reset ALL progress? A backup of the current save is kept.')&&confirm('Are you sure? This cannot be undone from the game.')){resetSave();this.render()}}
 }
}
