import {specs} from './power.js?v=9'
import {garage,defaults,store,read,book,log,fmt,speed} from './garage.js?v=11'
import {Drive,mult} from './drive.js?v=9'
import {AudioMotor} from './sound.js?v=12'
import {installDebugHud} from './debug-hud.js?v=2'
import {Graphics} from './graphics.js?v=10'
import {HUD} from './display.js?v=10'
import {loadInterior} from './cabin.js?v=10'
import {profile,commit,inverse,onChange,saveInfo} from './profile.js?v=9'
import {runTracker,onEconomy,levelProgress,setCarNames,grant,track,eventRecord,challenges} from './economy.js?v=1'
import {ComboHUD,toast,celebrateUnlock} from './hud-combo.js?v=1'
import {EVENT_BY,EventRun,reward,format,DIFFICULTY,MEDALS} from './events.js?v=1'
import {Career} from './career.js?v=1'
import {Workshop} from './workshop.js?v=1'
import {bindingEditor} from './controls.js?v=1'
import {applyBuild} from './mods.js?v=1'
import {getBuild} from './shop.js?v=1'
import {Photo} from './photo.js?v=8'
const $=id=>document.getElementById(id)
const hud=new HUD($('hud'),$('cockpit')),sound=new AudioMotor()
let state='menu',route=0,muted=false,drive,world,keys={},stamp=0,hide=0,timer=0,lastRead='',setting={...defaults,...read('settings',{})}
const alias={ArrowUp:'KeyW',ArrowDown:'KeyS',ArrowLeft:'KeyA',ArrowRight:'KeyD',ShiftRight:'KeyE',ShiftLeft:'KeyQ'}
const TIMES=['Day','Sunset','Night','Cycle'],WEATHER=['Clear','Rain','Storm']
let safe=false,keymap=inverse(),pad={},padPrev=[],photo=null,workshop=null
Object.defineProperty(setting,'assist',{get:()=>profile.assist,enumerable:false})
const fmtPC=n=>Math.floor(n).toLocaleString('en-US')
// Wallet chip: Redline Tokens, level and XP progress (menu and garage).
function wallet(){
 const L=levelProgress(),html='<b>'+fmtPC(profile.rt)+'</b> RT<span class="lv"><em>'+(profile.prestige?'P'+profile.prestige+' · ':'')+'LV '+L.level+'</em><i style="--p:'+(L.frac*100).toFixed(1)+'%"></i></span>'
 const w=$('wallet');if(w)w.innerHTML=html
}
onChange(wallet)
setCarNames(specs.map(s=>({key:s.key,label:s.label})))
const combo=new ComboHUD()
let tracker=null,careerUI=null,lastEvent=null,trackAt=0
// Economy notifications: toasts on the road and in the menu.
onEconomy((kind,d)=>{
 if(kind==='level'){toast({tag:'LEVEL UP',title:'Level '+d.level,body:'+'+fmtPC(d.rt)+' RT'+(d.unlocks.length?'  ·  Unlocked: '+d.unlocks.map(u=>u.name).join(', '):''),rarity:d.unlocks.length?'epic':'rare'});if(d.unlocks.length&&state!=='drive')celebrateUnlock({title:d.unlocks.map(u=>u.name).join(' · '),sub:'LEVEL '+d.level+' UNLOCK',rarity:'epic'})}
 else if(kind==='achievement')toast({tag:'ACHIEVEMENT',title:d.name,body:d.desc+(d.rt?'  ·  +'+fmtPC(d.rt)+' RT':''),rarity:'legendary'})
 else if(kind==='mastery')toast({tag:specs.find(s=>s.key===d.key)?.label.toUpperCase()+' MASTERY '+d.level,title:d.reward.name,body:'+'+fmtPC(d.reward.rt)+' RT',rarity:'mythic'})
 else if(kind==='challenge')toast({tag:'CHALLENGE COMPLETE',title:d.name,body:'Claim '+fmtPC(d.rt)+' RT in Career',rarity:'uncommon'})
 else if(kind==='prestige')celebrateUnlock({title:'PRESTIGE '+d.prestige,sub:'+'+fmtPC(d.rt)+' RT',rarity:'prestige'})
 wallet()
})
if(saveInfo.loadedFrom?.startsWith('backup'))setTimeout(()=>toast({tag:'SAVE RESTORED',title:'Progress recovered from a backup',body:'The main save was damaged; your latest backup was loaded.',rarity:'rare',ms:7000}),800)
try{safe=localStorage.getItem('redline-graphics')==='compatibility'}catch{}
if(new URLSearchParams(location.search).get('graphics')==='compatibility')safe=true
let motorClock=0,physicsAt=0,mixAt=0
let notified,previous,saveAt=0,fps=0,frameCount=0,frameStart=0,preview,revTime,revFrame,previewStart,held=false
const pick=garage(setting,stopPreview)
function stopPreview(){
 if(!preview)return
 ignitionState(false);pick.motor(null);cancelAnimationFrame(revFrame);held=false;sound.update(preview,false);preview=null;$('rev').classList.remove('on');$('rev').querySelector('span').textContent='Hold to rev'
}
function ignitionState(v){
 const btn=$('ign')
 btn.title=v?'Stop engine':'Start engine';btn.setAttribute('aria-label',btn.title);btn.setAttribute('aria-pressed',v)
}
$('ign').onclick=()=>preview?stopPreview():audition(false)
async function audition(revving=true){
 if(state!=='menu')return
 held=revving
 if(preview)return
 ignitionState(true)
 if(muted)$('sound').click()
 $('rev').classList.add('on')
 const sample=preview=new Drive(0,setting,announce);sample.traffic=[];sample.showroom=true
 await sound.start(setting.car).catch(()=>{})
 if(preview!==sample)return
 sound.ignition(sample.id);revTime=previewStart=performance.now()
 function loop(t){
  if(preview!==sample)return
  let dt=Math.max(.001,Math.min(.22,(t-revTime)*.001));revTime=t
  const duration=t-previewStart
  const key={Space:held&&duration>460}
  const count=Math.ceil(dt*120);for(let i=0;i<count;i++)sample.step(dt/count,key)
  sound.update(sample,!muted);pick.motor(sample)
  $('rev').querySelector('span').textContent=fmt(sample.rpm)+' RPM'

  revFrame=requestAnimationFrame(loop)
 }
 loop(revTime)
}
const rev=$('rev')
rev.onpointerdown=e=>{rev.setPointerCapture(e.pointerId);audition()}
rev.onlostpointercapture=rev.onpointerup=rev.onpointercancel=()=>held=false
rev.onkeydown=e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();audition()}}
rev.onkeyup=()=>held=false
function settings(){
 store('settings',setting);$('quality').selectedIndex=setting.quality;$('counter').textContent=setting.counter?'On':'Off';$('hands').textContent=setting.hands===false?'Off':'On'
 $('graphics').textContent=safe||world?.blocked?'Compatibility':world?.ready?'3D':'Auto'
 $('graphics').disabled=!!world?.blocked
 $('graphics').setAttribute('aria-pressed',String(safe||!!world?.blocked))
 $('tod').textContent=TIMES[setting.tod??0];$('weather').textContent=WEATHER[setting.weather??0]
 $('trans').textContent=setting.automatic?'Automatic':'Manual';$('unit').textContent=setting.metric?'KM/H':'MPH';$('density').textContent=['Light','Normal','Heavy'][setting.density]
}
function notice(msg){$('pop').innerText=msg;$('pop').style.opacity=1;clearTimeout(timer);timer=setTimeout(()=>$('pop').style.opacity=0,1300)}
function celebrate(id,msg){
 $(id).textContent=msg;$(id).style.animation='none';void $(id).offsetWidth;$(id).style.animation='prize 1.38s both'
}
function announce(kind,v){
 const before=tracker?tracker.rt:0
 tracker?.emit(kind,v)
 if(kind==='earned'){
  // Lifetime stats are counted by economy.track() through the run tracker.
  if(v[5]==='drift')celebrate('earned','DRIFT   +'+fmt(v[0]))
  else combo.pass(v)
  return
 }
 if(kind==='bank'){combo.bank(v,tracker?Math.max(0,tracker.rt-before):0);return}
 if(kind==='dropped'){combo.dropped(v);return}
 if(kind==='milestone'){combo.milestone(v);return}
 if(kind==='total'){profile.lifetime.crashes++;document.body.className='run crashed'+(drive?.event?' event':'');clear();if(!muted)sound.fx(kind,v);return}
 if(kind==='zone')notice(drive.city?'BAY CITY':'ALPINE PASS')
 else if(kind==='notice')notice(v)
 else if(!muted)sound.fx(kind,v)
}
// Conditions for Stargazer / Storm Chaser / Red Hot (read by the run tracker every 500 ms).
function envProbe(){
 const g=world?.graphics,k=g?.atmos?.k,h=g?.player?.heat
 return {night:k?k.night>.5:setting.tod===2,storm:setting.weather===2,heat:h?Math.max(h.front?.value||0,h.rear?.value||0):0}
}
function clear(){keys={};document.querySelectorAll('.on').forEach(b=>b.classList.remove('on'))}
function draw(dt){
 const back=!drive.total&&!!keys.KeyB
 world.draw(drive,dt,back)
 hud.draw(drive,back,drive.cam===1&&!back?world.base.rearPreview(drive):null)
 $('damage').style.opacity=drive.hurt*.66
 const name=drive.zone
 const set=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
 const d=drive
 if(d.total)return
 set('pts',fmt(d.score));set('pcRun','+'+fmt(tracker?tracker.rt:0)+' RT');set('drift',d.driftChain>0?'DRIFT  '+fmt(d.driftChain):'')
 set('combo',mult(d.streak)+'×')
 set('record','BEST   '+fmt(Math.max(book.best[specs.length][0],d.score)))
 combo.update(d)
 if(d.event)eventHud(d)
 // Valved exhaust: quiet when cruising, open above 3,500 rpm under load.
 if(d.spec.valved){const open=d.throttle>.45&&d.rpm>3500;d.spec.exhaustGain+=((open?d.spec.valved:1)-d.spec.exhaustGain)*Math.min(1,dt*6)}
 if(tracker&&performance.now()-trackAt>500){trackAt=performance.now();tracker.tick(d)}
 set('tele','TOP  '+speed(d.peak,setting)+'    ·    DAMAGE  '+Math.floor(d.damage)+'%'+(d.lights?'   ◉':'')+(d.signal===1?'   ▶':d.signal===-1?'   ◀':'')+(d.lineLock?'   LINE LOCK':d.launch?'   LAUNCH':''))
 if(d.time>saveAt){saveAt=d.time+1.5;log(d)}
 if(!notified&&previous>0&&d.score>previous){notified=true;celebrate('pb','NEW PERSONAL BEST')}
 frameCount++
 if(performance.now()-frameStart>800){
  fps=frameCount*1000/(performance.now()-frameStart);frameCount=0;frameStart=performance.now()
  const reduced=world.current===world.base&&fps<23
  if(reduced!==hud.reduced){hud.reduced=reduced;hud.resize();document.getElementById('viewport').classList.toggle('efficient',reduced)}
  set('perf',setting.counter?fps.toFixed(1)+' FPS   ·   '+(world.current===world.base?'COMPATIBILITY':'3D'):'')
 }
 $('prompt').textContent=d.spec.burnout&&d.speed<1?'W + H   BURNOUT   /   W + S   LAUNCH   /   C   CAMERA':d.roam?'X   REVERSE   /   TAB   MAP   /   C   CAMERA':setting.automatic?'W   ACCELERATE   /   S   BRAKE   /   '+keyName('Handbrake')+'   HANDBRAKE':'W   ACCELERATE   /   Q   E   SHIFT   /   '+keyName('Handbrake')+'   HANDBRAKE'
 
 if($('routeName').textContent!==name)$('routeName').textContent=name
 const units=setting.metric?' KM':' MI',distance=(drive.meters/(setting.metric?1000:1609.344)).toFixed(2)+units
 if(distance!==lastRead){$('dist').textContent=lastRead=distance}
 if($('passed').textContent!==drive.passes+' PASSED')$('passed').textContent=drive.passes+' PASSED'
 $('prompt').style.opacity=drive.time<5&&drive.speed<7&&drive.cam!==1?'1':'0'
}
// Keep engine RPM and short inputs responsive even on slow graphics hardware.
function advance(now){
 if(state!=='drive'||now<=physicsAt)return
 const dt=Math.min((now-physicsAt)*.001,.22)
 physicsAt=now
 const n=Math.ceil(dt*120)
 const input=gamepad()?{...keys,...pad}:keys
 for(let i=0;i<n;i++){
  if(drive.event&&!drive.event.done){if(!drive.event.tick(drive,dt/n,input)){endEvent();return}}
  drive.step(dt/n,input)
 }
 if(now-mixAt>=12){sound.update(drive,!muted);mixAt=now}
}
function clock(active){
 clearInterval(motorClock)
 if(active){
  physicsAt=stamp=performance.now();mixAt=0
  motorClock=setInterval(()=>advance(performance.now()),16)
 }
}
function tick(now){
 if(state!=='drive')return
 const dt=Math.min(Math.max((now-stamp)*.001,0),.22)
 stamp=now;advance(performance.now())
 draw(dt)
 if(drive.total&&drive.elapsed>1.24&&$('total').hidden)finish()
 if(drive.total&&drive.elapsed>4.3){sound.update(drive,false);state='results';clock(false);return}
 hide=requestAnimationFrame(tick)
}
function payout(d){
 if(!d||d.paid||d.meters<3)return;d.paid=true
 const pb=!d.event&&previous>0&&d.score>previous
 if(tracker){tracker.end(d,pb);if(state!=='drive')toast({tag:'RUN COMPLETE',title:'+'+fmt(tracker.rt)+' RT  ·  +'+fmt(tracker.xp)+' XP',body:fmt(d.score)+' points  ·  '+d.passes+' passed'+(pb?'  ·  Personal best':''),rarity:'rare',ms:3600})}
 tracker=null
 commit()
}
function finish(){
 const rt=tracker?.rt||0,xp=tracker?.xp||0
 payout(drive);log(drive,true)
 const d=drive,a=book.best[specs.length]
 $('endTitle').textContent=d.event?'TOTALLED  ·  '+d.event.e.name.toUpperCase():'TOTALED'
 $('endRewards').innerHTML='<span>+'+fmt(rt)+' <small>RT</small></span><span>+'+fmt(xp)+' <small>XP</small></span>'+(d.dropped?'<span class="lost">−'+fmt(d.dropped)+' <small>COMBO LOST</small></span>':'')
 $('summary').innerHTML=[['SCORE',fmt(d.score),fmt(a[0])],['TOP SPEED',speed(d.peak,setting),speed(a[1],setting)],['PASSED',d.passes,a[2]],['STREAK',d.best,a[3]]].map(([n,k,b])=>'<div>'+n+'<strong>'+k+'</strong><small>BEST '+b+'</small></div>').join('')
 $('total').hidden=false;$('restart').focus({preventScroll:true})
}
$('restart').onclick=()=>{menu();if(lastEvent)startEvent(lastEvent.id,lastEvent.diff);else startRun()}
$('change').onclick=()=>{menu();pick((setting.car+1)%specs.length);$('choose').children[setting.car].focus()}
$('home').onclick=()=>{lastEvent=null;menu()}
$('quality').onchange=()=>{setting.quality=$('quality').selectedIndex;settings();if(state==='paused')draw(0)}
$('hands').onclick=()=>{setting.hands=setting.hands===false;settings()}
// Time of day and weather are read live by the 3D world (atmos.js), so they also change mid-run.
function skyStep(kind){if(kind==='tod')setting.tod=((setting.tod??0)+1)%4;else setting.weather=((setting.weather??0)+1)%3;settings();return kind==='tod'?TIMES[setting.tod]:WEATHER[setting.weather]}
$('tod').onclick=()=>skyStep('tod')
$('weather').onclick=()=>skyStep('weather')
$('counter').onclick=()=>{setting.counter=!setting.counter;if(!setting.counter)$('perf').textContent='';settings()}
function play(){
 $('panel').close();clear();state='drive';clock(true)
 if(!muted)sound.start(setting.car).catch(()=>{})
 cancelAnimationFrame(hide);hide=requestAnimationFrame(tick)
}
function panel(){
 if(state==='load'||$('panel').open||drive?.total&&state!=='menu')return
 stopPreview()
 if(state==='drive'){state='paused';clock(false);cancelAnimationFrame(hide);clear();sound.update(drive,false)}
 const home=state==='menu'
 $('ptitle').textContent=home?'Controls':'Paused'
 $('resume').textContent=home?'Done':'Resume'
 $('panel').showModal();$('panel').scrollTop=0
}
function done(){if(state==='paused')play();else $('panel').close()}
function menu(){
 if(drive){payout(drive);log(drive,true)}
 $('total').hidden=true;$('total').classList.remove('evt');pick(setting.car)
 $('eventHud').hidden=true;document.body.classList.remove('event')
 
 state='menu';clock(false);clear();cancelAnimationFrame(hide);sound.update(drive,false);$('panel').close();document.body.className='home'
 $('loading').hidden=true;$('pop').style.opacity=0
}
function changeGraphics(){
 if(state==='load')return
 if(world?.blocked){if(state==='drive')notice('COMPATIBILITY GRAPHICS');return}
 // The shortcut always gives a driver a way to recover the road mid-run.
 safe=!safe
 try{localStorage.setItem('redline-graphics',safe?'compatibility':'auto')}catch{}
 if(world){
  world.preferSafe=safe
  if(!safe&&!world.blocked)world.prepare(false).then(settings)
  if(state==='drive'||state==='paused')draw(0)
 }
 settings()
 if(state==='drive')notice($('graphics').textContent.toUpperCase()+' GRAPHICS')
}
$('graphics').onclick=changeGraphics
async function startRun(ev=null){
 if(state!=='menu'||$('panel').open)return
 if(!(ev instanceof EventRun))ev=null
 loadInterior(setting.car);stopPreview();state='load';clear();document.activeElement.blur()
 const audioReady=muted?null:sound.start(setting.car).catch(()=>{})
 $('loading').hidden=false;$('loadMsg').textContent='Preparing the road…';$('prog').value=4;$('back').hidden=true
 try{
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
 const progress=n=>$('prog').value=4+n*14
 if(!world)world=new Graphics($('world'),progress,settings)
 await world.prepare(safe,setting.car)
 if(world.graphics?.player&&world.graphics.id===setting.car)applyBuild(world.graphics.player,getBuild(specs[setting.car].key),setting.car,{detail:world.graphics.lowPower?0:1})
 settings()
 $('prog').value=96;$('loadMsg').textContent='Starting the engine…'
 await new Promise(r=>setTimeout(r,40))
 // Events choose their own route and traffic density for this run only.
 const keepDensity=setting.density
 if(ev&&ev.e.density!=null)setting.density=ev.e.density
 drive=new Drive(ev?ev.e.route:route,setting,announce)
 setting.density=keepDensity
 tracker=runTracker(specs[setting.car],envProbe,{traffic:!ev||ev.e.type==='traffic'||ev.e.type==='endurance'});combo.reset()
 if(ev){ev.spec=drive.spec;drive.event=ev;ev.attach(drive);$('eventHud').hidden=false;document.body.classList.add('event');document.body.dataset.etype=ev.e.type}
 $('reverse').style.display=drive.roam?'':'none';notified=false;previous=book.best[specs.length][0];saveAt=1.5;frameStart=performance.now();frameCount=0
 const started=drive
 if(!muted)audioReady?.then(()=>{if(state==='drive'&&started===drive&&!muted&&drive.time<1.25)sound.ignition(drive.id)})
 world.xcam=0;world.resize();hud.resize();document.body.className='run'+(ev?' event':'');draw(0)
 $('loading').hidden=true;play()
 }catch(e){
 console.error(e)
 $('loadMsg').textContent=e?.message?.includes('WebGL')?'3D rendering is unavailable. Enable hardware acceleration or try another browser.':'The road could not load. Check your connection and try again.'
 $('back').hidden=false;world=null
 }
}
$('play').onclick=()=>{lastEvent=null;startRun()};$('controls').onclick=$('pauseBtn').onclick=panel
$('resume').onclick=$('closeBtn').onclick=done
$('panel').oncancel=e=>{e.preventDefault();done()}
$('quit').onclick=$('back').onclick=menu
$('trans').onclick=()=>{setting.automatic=!setting.automatic;settings()}
$('unit').onclick=()=>{setting.metric=!setting.metric;settings();if(state==='menu')pick(setting.car)}
$('density').onclick=()=>{setting.density=(setting.density+1)%3;settings();if(state==='paused')$('density').textContent+=' · next run'}
$('fs').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}}
if(!document.fullscreenEnabled)$('fs').style.display='none'
$('sound').onclick=()=>{
 muted=!muted;$('sound').querySelector('use').setAttribute('href',muted?'#off':'#snd');$('sound').setAttribute('aria-label',muted?'Enable sound':'Mute sound')
 if(!muted&&state==='drive')sound.start(setting.car).catch(()=>{})
 if(muted&&preview)stopPreview()
}
$('viewBtn').onclick=()=>{if(state==='drive'&&!drive.total){
 // chase → cockpit → hood → bumper (bumper needs the 3D renderer; the 2D fallback cycles the first three)
 const views=world?.current&&world.current===world.graphics?[0,1,2,4]:[0,1,2]
 drive.cam=views[(views.indexOf(drive.cam)+1)%views.length];notice({0:'CHASE',1:'COCKPIT',2:'HOOD',4:'BUMPER'}[drive.cam])}}
const routes=document.querySelectorAll('.route')
routes.forEach((b,i)=>b.onclick=()=>{route=i;routes.forEach((el,j)=>el.setAttribute('aria-pressed',i===j))})
function action(code){
 if(code==='KeyM')$('sound').click()
 if(code==='KeyF')$('fs').click()
 if(code==='KeyP'){if(state==='drive')panel();else if(state==='paused')done();return}
 if(state!=='drive'||drive.total)return
 switch(code){
 case 'KeyL':drive.lights=!drive.lights;notice(drive.lights?'HEADLIGHTS ON':'HEADLIGHTS OFF');break
 case 'KeyT':notice('TIME  '+skyStep('tod').toUpperCase());break
 case 'KeyY':notice('WEATHER  '+skyStep('weather').toUpperCase());break
 case 'KeyV':case 'KeyZ':{let l=code==='KeyZ'?-1:1;drive.signal=drive.signal===l?0:l;break}
 case 'KeyX':if(drive.roam){if(drive.speed>.65)notice('STOP TO CHANGE DIRECTION');else{drive.reverse=!drive.reverse;drive.gear=1;notice(drive.reverse?'REVERSE   /   W':'DRIVE')}}break
 case 'Tab':if(drive.roam)drive.map=!drive.map;break
 case 'Escape': panel();break
 case 'KeyE':drive.shift(1);break
 case 'KeyQ':drive.shift(-1);break
 case 'KeyC':$('viewBtn').click();break
 case 'KeyR':drive.reset();break
 case 'KeyK':if(drive.pool>0||drive.comboBase)drive.bank('manual');break
 case 'KeyG':changeGraphics();break
 case 'KeyO':openPhoto();break
 }
}
window.addEventListener('keydown',e=>{
 if($('board').open)return
 if(drive?.total&&state!=='menu'){if(e.code==='Enter'&&!$('total').hidden&&e.target===document.body)$('restart').click();return}
 if(e.metaKey||e.altKey||e.ctrlKey)return
 if(e.code==='Escape'&&$('panel').open)return
 const code=keymap[e.code]||alias[e.code]||e.code
 if(state==='photo')return
 if(state==='menu'&&!$('panel').open){
 if(e.code==='Space'&&preview){e.preventDefault();held=true;return}
 if(e.code==='Enter'&&(e.target===document.body||e.target.matches('.route'))){e.preventDefault();startRun();return}
 if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();pick((setting.car+(code==='KeyD'?1:specs.length-1))%specs.length);return}
 }
 if(state==='drive'&&['Space','Handbrake','Rev','KeyA','KeyD','KeyW','KeyS','KeyQ','KeyE','KeyC','KeyB','KeyH','KeyR','KeyG','Tab','Escape'].includes(code)||e.code==='Space'){e.preventDefault();keys[code]=true}
 if(!e.repeat)action(code)
})
window.addEventListener('keyup',e=>{keys[keymap[e.code]||alias[e.code]||e.code]=false;if(e.code==='Space'&&preview)held=false})
document.querySelectorAll('[data-key]').forEach(b=>{
 const code=b.dataset.key
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys[code]=true;b.classList.add('on');action(code)}
 b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>{keys[code]=false;b.classList.remove('on')}
})
window.addEventListener('blur',()=>{clear();stopPreview();if(state==='drive')panel()})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='drive')panel()})
window.addEventListener('resize',()=>{hud.resize();world?.resize();if(state==='paused')draw(0)})
settings()

window.addEventListener('pagehide',()=>{if(drive)log(drive,true)})


function keyName(a){const k=Object.keys(keymap).find(c=>keymap[c]===a)||'';return k.replace(/^Key/,'').replace(/^Digit/,'').toUpperCase()}
// Gamepad (standard mapping). Triggers and stick are analog-thresholded; buttons
// fire the same actions as the keyboard. The handbrake button is remappable.
function gamepad(){
 const g=[...(navigator.getGamepads?.()||[])].find(p=>p&&p.connected)
 if(!g){pad={};return false}
 const b=i=>!!g.buttons[i]?.pressed,val=i=>g.buttons[i]?.value||0,ax=g.axes[0]||0
 const hb=[0,1,2,3][profile.pad.handbrake]
 pad={KeyW:val(7)>.15||b(12)&&false,KeyS:val(6)>.15,Axis:Math.abs(ax)>.12?ax:null,Handbrake:b(hb),Rev:b(10),KeyB:b(11)}
 if(!pad.KeyW)delete pad.KeyW;if(!pad.KeyS)delete pad.KeyS;if(!pad.Handbrake)delete pad.Handbrake;if(!pad.Rev)delete pad.Rev;if(!pad.KeyB)delete pad.KeyB
 const edge=(i,code)=>{if(b(i)&&!padPrev[i])action(code)}
 edge(4,'KeyQ');edge(5,'KeyE');edge(12,'KeyK');edge(3===hb?1:3,'KeyC');edge(8,'KeyR');edge(14,'KeyZ');edge(15,'KeyV');edge(13,'KeyL')
 if(b(9)&&!padPrev[9]){if(state==='drive')panel();else if(state==='paused')done()}
 padPrev=g.buttons.map(x=>x.pressed)
 return true
}
function openPhoto(){
 if(state!=='drive'||drive.total||!world)return
 state='photo';clock(false);cancelAnimationFrame(hide);clear();sound.update(drive,false)
 photo=new Photo(world,drive,()=>{photo=null;state='paused';play()})
}
$('shopBtn').onclick=()=>{
 if(state!=='menu')return
 stopPreview();workshop??=new Workshop()
 workshop.open(setting.car,id=>{pick(id??setting.car);wallet()})
}
bindingEditor($('bindings'),()=>{keymap=inverse()})
$('careerBtn').onclick=()=>{
 if(state!=='menu')return
 stopPreview();careerUI??=new Career({specs,onEvent:(id,diff)=>{careerUI.close();startEvent(id,diff)},car:()=>setting.car})
 careerUI.open(()=>{wallet();pick(setting.car)})
}
$('bankBtn').onpointerdown=e=>{e.preventDefault();action('KeyK')}
// ---------- Events ----------
function startEvent(id,diff=0){
 const e=EVENT_BY[id];if(!e||state!=='menu')return
 if(e.car){const i=specs.findIndex(s=>s.key===e.car);if(i>=0&&i!==setting.car)pick(i)}
 lastEvent={id,diff}
 startRun(new EventRun(e,diff,specs[setting.car]))
}
function eventHud(d){
 const h=d.event.hud(d),set=(id,v)=>{if($(id).textContent!==v)$(id).textContent=v}
 set('evMain',h.main||'');set('evSub',h.sub||'');set('evBig',h.big||'')
 $('evBig').classList.toggle('on',!!h.big)
 $('evBar').style.transform='scaleX('+Math.max(0,Math.min(1,h.bar??0))+')'
 $('evRival').style.left=h.rival!=null?(Math.min(1,h.rival)*100)+'%':'-99%'
}
function endEvent(){
 const d=drive,run=d.event;if(!run||run.reported)return;run.reported=true
 const e=run.e,key=specs[setting.car].key,rec=eventRecord(e.id+':'+run.diff,key)
 const better=v=>v!=null&&(rec.best==null||(e.better==='low'?v<rec.best:v>rec.best))
 const first=run.medal>=3&&rec.medal<3,pb=better(run.value)
 const r=reward(e,run.diff,run.medal,first)
 rec.runs++;rec.medal=Math.max(rec.medal,run.medal);if(pb)rec.best=run.value
 grant(r.rt,'event',r.xp)
 track('event',{car:key,type:e.type,medal:run.medal,win:run.win||run.medal>=3})
 const rt=tracker?.rt||0,xp=tracker?.xp||0
 payout(d);log(d,true)
 state='results';clock(false);sound.update(d,false);clear()
 const t=run.t,m=run.medal
 $('endTitle').textContent=(m?MEDALS[m].toUpperCase()+'  ·  ':'')+e.name.toUpperCase()
 $('summary').innerHTML=[['RESULT',format(e,run.value)+(run.why?' · '+run.why:''),pb?'NEW BEST':'BEST '+format(e,rec.best)],['DIFFICULTY',DIFFICULTY[run.diff].name,e.car?specs.find(s=>s.key===e.car).label:specs[setting.car].label],
  ...(t?[['TARGETS','<i class="m1">'+format(e,t[0])+'</i> <i class="m2">'+format(e,t[1])+'</i> <i class="m3">'+format(e,t[2])+'</i>','BRONZE · SILVER · GOLD']]:[['RIVAL',run.win?'BEATEN':'AHEAD','GOLD = WIN']])]
  .map(([n,k,b])=>'<div>'+n+'<strong>'+k+'</strong><small>'+b+'</small></div>').join('')
 $('endRewards').innerHTML='<span class="medal m'+m+'">'+MEDALS[m]+'</span><span>+'+fmt(rt)+' <small>RT</small></span><span>+'+fmt(xp)+' <small>XP</small></span>'+(first?'<span class="first">FIRST GOLD ×3</span>':'')
 $('total').classList.add('evt');$('total').hidden=false;$('eventHud').hidden=true;$('restart').focus({preventScroll:true})
 document.body.className='run results'
}
function assists(){
 const a=profile.assist
 $('tc').textContent=a.tc?'On':'Off';$('esc').textContent=a.esc?'On':'Off';$('driftAssist').textContent=a.drift?'On':'Off'
}
for(const [id,k] of [['tc','tc'],['esc','esc'],['driftAssist','drift']])$(id).onclick=()=>{profile.assist[k]=!profile.assist[k];commit();assists()}
assists();wallet()
// Read-only hooks for automated tests (Tests/expansion-test.mjs).
window.__redline={get drive(){return drive},get state(){return state},sound,get world(){return world},profile}
// F3 / ` : developer HUD (telemetry, camera, renderer, active audio stems, bus meters)
window.__redline.debugHud=installDebugHud(()=>window.__redline)
