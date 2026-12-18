import {specs} from './power.js?v=9'
import {garage,defaults,store,read,book,log,fmt,speed} from './garage.js?v=10'
import {Drive,mult} from './drive.js?v=9'
import {AudioMotor} from './sound.js?v=12'
import {installDebugHud} from './debug-hud.js?v=2'
import {Graphics} from './graphics.js?v=10'
import {HUD} from './display.js?v=10'
import {loadInterior} from './cabin.js?v=10'
import {profile,earn,stat,commit,PC,inverse,custom,onChange} from './profile.js?v=9'
import {applyCustom} from './custom.js?v=10'
import {Showroom,bindingEditor} from './showroom.js?v=10'
import {Photo} from './photo.js?v=8'
const $=id=>document.getElementById(id)
const hud=new HUD($('hud'),$('cockpit')),sound=new AudioMotor()
let state='menu',route=0,muted=false,drive,world,keys={},stamp=0,hide=0,timer=0,lastRead='',setting={...defaults,...read('settings',{})}
const alias={ArrowUp:'KeyW',ArrowDown:'KeyS',ArrowLeft:'KeyA',ArrowRight:'KeyD',ShiftRight:'KeyE',ShiftLeft:'KeyQ'}
const TIMES=['Day','Sunset','Night','Cycle'],WEATHER=['Clear','Rain','Storm']
let safe=false,keymap=inverse(),pad={},padPrev=[],photo=null,showroom=null
Object.defineProperty(setting,'assist',{get:()=>profile.assist,enumerable:false})
const fmtPC=n=>Math.floor(n).toLocaleString('en-US')
function wallet(){const w=$('wallet');if(w)w.innerHTML='<b>'+fmtPC(profile.pc)+'</b> PC'}
onChange(wallet)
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
 if(kind==='earned'){
  if(v[4]){earn(v[4]);if(v[5]==='drift'){stat('drifts');stat('driftPoints',v[0])}else{stat('passes');if(v[5]!=='overtake')stat(v[5])}}
  celebrate('earned','+'+fmt(v[0])+'   '+v[1]+'   ×'+v[2]+(v[4]?'   +'+fmt(v[4])+' PC':''))
  if(v[3])celebrate('pb','CLEAN STREAK   '+drive.streak+'   /   '+v[2]+'× COMBO')
  return
 }
 if(kind==='total'){stat('crashes');document.body.className='run crashed';clear();if(!muted)sound.fx(kind,v);return}
 if(kind==='zone')notice(drive.city?'BAY CITY':'ALPINE PASS')
 else if(kind==='notice')notice(v)
 else if(!muted)sound.fx(kind,v)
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
 set('pts',fmt(d.score));set('pcRun','+'+fmt(d.credits)+' PC');set('drift',d.driftChain>0?'DRIFT  '+fmt(d.driftChain):'')
set('combo',mult(d.streak)+'×')
 set('record','BEST   '+fmt(Math.max(book.best[specs.length][0],d.score)))
 document.querySelector('.comboRail i').style.transform='scaleX('+d.risk/8+')'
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
 for(let i=0;i<n;i++)drive.step(dt/n,input)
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
 stat('runs');stat('meters',d.meters)
 if(previous>0&&d.score>previous){earn(PC.pb);stat('pbs');notice('PERSONAL BEST BONUS   +'+PC.pb+' PC')}
 commit()
}
function finish(){
 payout(drive);log(drive,true)
 const d=drive,a=book.best[specs.length]
 $('summary').innerHTML=[['SCORE',fmt(d.score),fmt(a[0])],['TOP SPEED',speed(d.peak,setting),speed(a[1],setting)],['PASSED',d.passes,a[2]],['STREAK',d.best,a[3]]].map(([n,k,b])=>'<div>'+n+'<strong>'+k+'</strong><small>BEST '+b+'</small></div>').join('')
 $('total').hidden=false;$('restart').focus({preventScroll:true})
}
$('restart').onclick=()=>{menu();startRun()}
$('change').onclick=()=>{menu();pick((setting.car+1)%specs.length);$('choose').children[setting.car].focus()}
$('home').onclick=()=>menu()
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
 $('total').hidden=true;pick(setting.car)
 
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
async function startRun(){
 if(state!=='menu'||$('panel').open)return
 loadInterior(setting.car);stopPreview();state='load';clear();document.activeElement.blur()
 const audioReady=muted?null:sound.start(setting.car).catch(()=>{})
 $('loading').hidden=false;$('loadMsg').textContent='Preparing the road…';$('prog').value=4;$('back').hidden=true
 try{
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
 const progress=n=>$('prog').value=4+n*14
 if(!world)world=new Graphics($('world'),progress,settings)
 await world.prepare(safe,setting.car)
 if(world.graphics?.player&&world.graphics.id===setting.car)applyCustom(world.graphics.player,custom(specs[setting.car].key),setting.car)
 settings()
 $('prog').value=96;$('loadMsg').textContent='Starting the engine…'
 await new Promise(r=>setTimeout(r,40))
 drive=new Drive(route,setting,announce)
 $('reverse').style.display=drive.roam?'':'none';notified=false;previous=book.best[specs.length][0];saveAt=1.5;frameStart=performance.now();frameCount=0
 const started=drive
 if(!muted)audioReady?.then(()=>{if(state==='drive'&&started===drive&&!muted&&drive.time<1.25)sound.ignition(drive.id)})
 world.xcam=0;world.resize();hud.resize();document.body.className='run';draw(0)
 $('loading').hidden=true;play()
 }catch(e){
 console.error(e)
 $('loadMsg').textContent=e?.message?.includes('WebGL')?'3D rendering is unavailable. Enable hardware acceleration or try another browser.':'The road could not load. Check your connection and try again.'
 $('back').hidden=false;world=null
 }
}
$('play').onclick=startRun;$('controls').onclick=$('pauseBtn').onclick=panel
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
 edge(4,'KeyQ');edge(5,'KeyE');edge(3===hb?1:3,'KeyC');edge(8,'KeyR');edge(14,'KeyZ');edge(15,'KeyV');edge(13,'KeyL')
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
 stopPreview();showroom??=new Showroom()
 showroom.open(setting.car,()=>{pick(setting.car);wallet()})
}
bindingEditor($('bindings'),()=>{keymap=inverse()})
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
