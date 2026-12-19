// Traffic combo HUD and economy toasts (DOM, styled in phase2.css).
// Score (banked, protected) · multiplier tier · live combo bonus pool · combo
// window rail · streak and next tier · pass feed · bank / lost / milestone
// calls · Redline Tokens earned this run. Toasts announce level-ups,
// achievements, mastery, challenges and purchases in the menu and on the road.
import {mult,nextTier,WINDOW} from './drive.js?v=10'
const $=id=>document.getElementById(id)
const fmt=n=>Math.floor(n).toLocaleString('en-US')
const TIER_CLASS=m=>m>=10?'t7':m>=8?'t6':m>=5?'t5':m>=4?'t4':m>=3?'t3':m>=2?'t2':m>=1.5?'t1':'t0'
const ESC=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))

export class ComboHUD{
 constructor(){
  this.box=$('comboBox');this.pool=$('pool');this.streakEl=$('streakN');this.next=$('nextTier');this.feed=$('feed');this.call=$('bigCall');this.rail=document.querySelector('#scorebar .comboRail i')
  this.last={pool:-1,streak:-1,tier:''};this.callTimer=0
 }
 reset(){
  this.feed.innerHTML='';this.call.className='';this.call.textContent='';this.last={pool:-1,streak:-1,tier:''}
  this.box.className='cbx t0 idle'
 }
 update(d){
  const m=mult(d.streak),tier=TIER_CLASS(m)
  if(tier!==this.last.tier){this.box.classList.remove(this.last.tier||'t0');this.box.classList.add(tier);this.last.tier=tier}
  this.box.classList.toggle('idle',!d.streak)
  this.box.classList.toggle('hot',d.streak>0&&d.risk<2.2)
  const pool=Math.round(d.pool)
  if(pool!==this.last.pool){this.pool.textContent=pool?'+'+fmt(pool):'';this.last.pool=pool}
  if(d.streak!==this.last.streak){
   this.streakEl.textContent=d.streak
   const n=nextTier(d.streak)
   this.next.textContent=n?(n[0]-d.streak)+' TO ×'+n[1]:'MAX MULTIPLIER'
   this.last.streak=d.streak
  }
  this.rail.style.transform='scaleX('+Math.max(0,d.risk/WINDOW)+')'
 }
 pass(v){
  const x=v[6]||{},kind=x.style==='exceptional'?'k-prec':x.style==='nearMiss'?'k-close':'k-pass'
  const speed=x.kind==='veryHigh'?'<i>VERY HIGH SPEED</i>':x.kind==='highSpeed'?'<i>SPEED BONUS</i>':''
  const el=document.createElement('div');el.className='fi '+kind
  el.innerHTML='<b>'+ESC(v[1])+'</b>'+speed+'<span>+'+fmt(v[0])+'</span>'+(v[2]>1?'<em>×'+v[2]+'</em>':'')
  this.feed.prepend(el);while(this.feed.children.length>4)this.feed.lastChild.remove()
  setTimeout(()=>el.classList.add('out'),1500);setTimeout(()=>el.remove(),2100)
  if(v[3]){this.box.classList.remove('up');void this.box.offsetWidth;this.box.classList.add('up')}
 }
 big(cls,html,ms=1500){
  clearTimeout(this.callTimer);this.call.className='';void this.call.offsetWidth
  this.call.innerHTML=html;this.call.className='show '+cls
  this.callTimer=setTimeout(()=>this.call.className='',ms)
 }
 milestone(v){this.big('ms','<small>'+v[0]+'-CAR STREAK</small>+'+fmt(v[1]),1600)}
 bank(v,rt){
  const total=(v[0]||0)+(v[3]||0)
  if(!v[0]&&total<400)return
  this.big('bank','<small>COMBO BANKED'+(v[2]==='manual'?' · CASHED OUT':'')+'</small>+'+fmt(v[0]||total)+(rt?'<em>+'+fmt(rt)+' RT</em>':''),1700)
  this.box.classList.remove('banked');void this.box.offsetWidth;this.box.classList.add('banked')
 }
 dropped(v){
  if(!v[0])return
  this.big('lost','<small>COMBO LOST</small>−'+fmt(v[0]),1500)
  this.box.classList.remove('shake');void this.box.offsetWidth;this.box.classList.add('shake')
 }
}

// ---------- Toasts ----------
let host=null
function ensure(){host??=$('toasts');return host}
export function toast({title,body='',tag='',rarity='',icon='',ms=4200}){
 const h=ensure();if(!h)return
 const el=document.createElement('div');el.className='toast'+(rarity?' r-'+rarity:'')
 el.innerHTML=(icon?'<i class="ti">'+icon+'</i>':'')+'<div>'+(tag?'<small>'+ESC(tag)+'</small>':'')+'<b>'+ESC(title)+'</b>'+(body?'<p>'+ESC(body)+'</p>':'')+'</div>'
 h.append(el);while(h.children.length>4)h.firstChild.remove()
 requestAnimationFrame(()=>el.classList.add('in'))
 setTimeout(()=>el.classList.add('out'),ms);setTimeout(()=>el.remove(),ms+600)
}
// Full-screen unlock celebration (purchases of rare+ items, level gates, prestige).
export function celebrateUnlock({title,sub='',rarity='rare',note=''}){
 let el=$('unlockFx')
 if(!el){el=document.createElement('div');el.id='unlockFx';document.body.append(el)}
 el.className='';void el.offsetWidth
 el.innerHTML='<div class="uf-burst"></div><div class="uf-card"><small>'+ESC(sub)+'</small><b>'+ESC(title)+'</b>'+(note?'<p>'+ESC(note)+'</p>':'')+'</div>'
 el.className='show r-'+rarity
 clearTimeout(el._t);el._t=setTimeout(()=>el.className='',2600)
 el.onclick=()=>el.className=''
}
