// Rev bay: start the engine in the garage (or on the menu) and rev it in neutral.
// Inputs:
//   throttle slider (a spring-loaded pedal unless Hold is on), BLIP button, RPM-hold presets;
//   keyboard: Space blip, I ignition, H hold, Up/Down ±10 %, 1-9/0 = 10-100 %, X exhaust camera;
//   controller: right trigger analog throttle, A blip, X ignition, Y exhaust camera, RB next RPM preset.
// The tachometer, the engine sound and the exhaust effects all read one simulated engine
// (Drive in showroom mode, power.js freeRev), so they cannot drift apart.
const clamp=(n,l=0,h=1)=>Math.min(h,Math.max(n,l))
const css=`
.rv{position:absolute;z-index:6;right:20px;bottom:96px;width:560px;padding:10px 14px 12px;border:1px solid #ffffff17;border-radius:16px;background:#0b0e13d9;backdrop-filter:blur(18px) saturate(1.2);color:#eef1f4;font:13px/1.3 Barlow,system-ui,sans-serif;user-select:none;box-shadow:0 18px 50px #0008;display:grid;grid-template-columns:210px 1fr;column-gap:14px}
.rv[hidden]{display:none}
.rv button{font:inherit;color:inherit;cursor:pointer}
.rv-head{grid-column:1/-1;display:flex;align-items:center;gap:8px;margin-bottom:4px}
.rv-head .rv-min{all:unset;cursor:pointer;font:600 10.5px Barlow;letter-spacing:.26em;color:#ffd778;flex:1}
.rv-head .rv-min:focus-visible{outline:2px solid #ffd778;outline-offset:3px}
.rv-ign{display:flex;align-items:center;gap:7px;padding:6px 12px 6px 8px;border:1px solid #ffffff22;border-radius:999px;background:#ffffff0a;font-size:11px;letter-spacing:.14em;text-transform:uppercase}
.rv-ign i{width:10px;height:10px;border-radius:50%;background:#5a1414;box-shadow:inset 0 0 0 1px #ff5a5a55}
.rv.on .rv-ign i{background:#3cff8f;box-shadow:0 0 10px #3cff8f}
.rv-cam{padding:6px 10px;border:1px solid #ffffff22;border-radius:999px;background:none;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#ffffffa6}
.rv-cam[aria-pressed=true]{color:#ffd778;border-color:#ffd77877}
.rv .rv-tach{position:static;inset:auto;display:block;width:210px;height:165px;align-self:center}
.rv-ctl{display:flex;flex-direction:column;justify-content:center;gap:7px;min-width:0}
.rv-row{display:flex;align-items:center;gap:8px}
.rv-row label{font-size:10.5px;letter-spacing:.18em;color:#ffffff80;width:66px}
.rv-thr{flex:1;accent-color:#ff4b2b;height:22px;min-width:0}
.rv-val{width:40px;text-align:right;font:600 13px Digits,Barlow,monospace;color:#fff}
.rv-btns{display:grid;grid-template-columns:1.3fr 1fr;gap:6px}
.rv-blip{padding:10px 0;border:0;border-radius:10px;background:linear-gradient(#ff5a36,#c8231b);font-weight:700;letter-spacing:.2em;font-size:12px;touch-action:none}
.rv-blip.on{filter:brightness(1.3);box-shadow:0 0 18px #ff4b2b88}
.rv-hold{padding:10px 0;border:1px solid #ffffff26;border-radius:10px;background:#ffffff08;letter-spacing:.16em;font-size:11px;text-transform:uppercase}
.rv-hold[aria-pressed=true]{background:#ffd77822;border-color:#ffd778;color:#ffd778}
.rv-presets{display:flex;gap:5px;align-items:center}
.rv-presets label{font-size:10.5px;letter-spacing:.18em;color:#ffffff80;width:66px;flex:none}
.rv-presets button{flex:1;padding:6px 0;border:1px solid #ffffff1c;border-radius:8px;background:none;font-size:11px;letter-spacing:.06em;color:#ffffffb0}
.rv-presets button[aria-pressed=true]{border-color:#ff7a52;color:#ff9a76;background:#ff4b2b14}
.rv-keys{font-size:10px;letter-spacing:.05em;color:#ffffff59;line-height:1.45}
.rv:not(.on) .rv-row,.rv:not(.on) .rv-presets{opacity:.42;pointer-events:none}
.rv.min{width:auto;grid-template-columns:auto}.rv.min .rv-ctl,.rv.min .rv-cam{display:none}.rv.min .rv-tach{width:150px;height:118px}
#workshop:has(.rv:not(.min)) .ws-hint{display:none}
@media (max-height:760px){.rv-keys{display:none}}
@media (max-width:820px){.rv{right:8px;bottom:auto;top:146px;width:auto;grid-template-columns:150px;padding:8px 10px}.rv .rv-tach{width:150px;height:118px}.rv-keys,.rv-presets,.rv-row{display:none}.rv-btns{grid-template-columns:1fr}.rv-ctl{gap:5px}.rv-head{flex-wrap:wrap}.rv-head .rv-min{letter-spacing:.16em;font-size:10px}.rv.min{padding:5px 6px 5px 12px;border-radius:999px}.rv.min .rv-tach{display:none}.rv.min .rv-head{margin:0;flex-wrap:nowrap}.rv.min .rv-head .rv-min:after{content:' ▾'}.rv.min .rv-ign{padding:5px 10px 5px 7px}}
`
export class RevBay{
 // host: {sound, Drive, settings, specs, muted:()=>bool, onCam:(on)=>void, onState:(running)=>void}
 constructor(host){
  this.h=host;this.d=null;this.id=0;this.thr=0;this.hold=false;this.blip=0;this.drag=false;this.target=0;this.cam=false
  this.needle=0;this.padPrev=[];this.integral=0;this.limitFlash=0;this.active=()=>true
  if(!document.getElementById('rv-css')){const s=document.createElement('style');s.id='rv-css';s.textContent=css;document.head.append(s)}
  const el=this.el=document.createElement('div');el.className='rv';el.setAttribute('role','group');el.setAttribute('aria-label','Engine rev controls')
  el.innerHTML=`<div class="rv-head"><button class="rv-min" aria-expanded="true" title="Show or hide the rev controls">ENGINE · REV BAY</button><button class="rv-cam" aria-pressed="false" title="Exhaust camera (X)">Exhaust cam</button><button class="rv-ign" aria-pressed="false" title="Start or stop the engine (I)"><i></i><span>Start</span></button></div>
<canvas class="rv-tach" width="420" height="330" role="img" aria-label="Tachometer"></canvas>
<div class="rv-ctl">
<div class="rv-row"><label for="rvThr">THROTTLE</label><input id="rvThr" class="rv-thr" type="range" min="0" max="100" step="1" value="0" aria-label="Throttle"><span class="rv-val">0%</span></div>
<div class="rv-btns"><button class="rv-blip" title="Hold for full throttle (Space)">HOLD TO REV</button><button class="rv-hold" aria-pressed="false" title="Keep the throttle where the slider is (H)">Hold</button></div>
<div class="rv-presets" role="group" aria-label="Hold RPM"></div>
<div class="rv-keys">Space rev · ↑↓ or 1–0 throttle · H hold · I engine · X exhaust cam<br>Controller: RT throttle · A rev · X engine · Y camera · RB hold RPM</div></div>`
  this.q=s=>el.querySelector(s)
  this.tach=this.q('.rv-tach');this.g=this.tach.getContext('2d')
  this.slider=this.q('.rv-thr')
  this.q('.rv-ign').onclick=()=>this.toggle()
  this.q('.rv-cam').onclick=()=>this.setCam(!this.cam)
  this.q('.rv-hold').onclick=()=>this.setHold(!this.hold)
  this.q('.rv-min').onclick=()=>{const m=this.el.classList.toggle('min');this.q('.rv-min').setAttribute('aria-expanded',!m)}
  // Phones start with the bay folded to one line so it does not cover the car.
  if(matchMedia('(max-width:820px)').matches){this.el.classList.add('min');this.q('.rv-min').setAttribute('aria-expanded',false)}
  const blip=this.q('.rv-blip')
  blip.onpointerdown=e=>{e.preventDefault();blip.setPointerCapture(e.pointerId);if(!this.d)this.start();this.blip|=1;this.target=0;this.ui()}
  blip.onpointerup=blip.onpointercancel=blip.onlostpointercapture=()=>{this.blip&=~1;this.ui()}
  this.slider.addEventListener('pointerdown',()=>{this.drag=true;this.target=0})
  this.slider.addEventListener('input',()=>{this.thr=this.slider.value/100;this.target=0;this.ui()})
  const release=()=>{this.drag=false}
  this.slider.addEventListener('pointerup',release);this.slider.addEventListener('pointercancel',release);this.slider.addEventListener('blur',release)
  this.keyDown=e=>this.key(e,true);this.keyUp=e=>this.key(e,false)
  addEventListener('keydown',this.keyDown,true);addEventListener('keyup',this.keyUp,true)
  this.ui();this.draw()
 }
 mount(parent){parent.append(this.el);return this}
 presets(){
  const p=this.spec(),box=this.q('.rv-presets'),lim=p.limit
  const list=[[Math.round(lim*.35/500)*500,''],[Math.round(lim*.6/500)*500,''],[lim,'LIMIT']]
  this.list=list.map(a=>a[0])
  box.innerHTML='<label>HOLD RPM</label>'+list.map(([r,t])=>`<button data-rpm="${r}" aria-pressed="false">${t||(r/1000).toFixed(1)+'k'}</button>`).join('')
  box.querySelectorAll('button').forEach(b=>b.onclick=()=>{if(!this.d)this.start();this.target=this.target===+b.dataset.rpm?0:+b.dataset.rpm;this.integral=0;this.ui()})
 }
 spec(){return this.d?.spec||this.h.specs[this.id]}
 setCar(id){
  const was=!!this.d;this.stop();this.id=id;this.needle=0;this.presets();this.ui();this.draw()
  if(was)this.start()
 }
 async start(){
  if(this.d||this.starting)return
  const {sound,Drive,settings}=this.h
  this.starting=true
  const d=new Drive(0,{...settings,car:this.id},(k,v)=>{if(!this.h.muted())sound.fx(k,v)})
  d.traffic=[];d.showroom=true;d.lights=true
  try{await sound.start(this.id)}catch{}
  this.starting=false
  if(!this.el.isConnected)return
  this.d=d;this.started=performance.now()
  if(!this.h.muted())sound.ignition(this.id)
  this.ui();this.h.onState?.(true)
 }
 stop(){
  if(!this.d)return
  this.h.sound.update(this.d,false);this.d=null;this.blip=0;this.target=0;this.ui();this.draw();this.h.onState?.(false)
 }
 toggle(){this.d?this.stop():this.start()}
 setHold(v){this.hold=v;if(v)this.target=0;this.ui()}
 setCam(v){this.cam=v;this.h.onCam?.(v);this.ui()}
 key(e,down){
  if(!this.el.isConnected||this.el.hidden||!this.active?.())return
  if(e.metaKey||e.ctrlKey||e.altKey)return
  const t=e.target;if(t&&t!==this.slider&&t.closest?.('input,textarea,select,[contenteditable=true]'))return
  const c=e.code;let used=true
  if(c==='Space'){if(down&&!e.repeat&&!this.d)this.start();if(down)this.blip|=2;else this.blip&=~2;this.target=0}
  else if(!down){used=false}
  else if(c==='KeyI'){if(!e.repeat)this.toggle()}
  else if(c==='KeyH'){if(!e.repeat)this.setHold(!this.hold)}
  else if(c==='KeyX'){if(!e.repeat)this.setCam(!this.cam)}
  else if(c==='ArrowUp'||c==='ArrowDown'){this.thr=clamp(Math.round(this.thr*10+(c==='ArrowUp'?1:-1))/10);this.hold=true;this.target=0}
  else if(/^Digit\d$/.test(c)){const n=+c.slice(5);this.thr=n?n/10:1;this.hold=true;this.target=0}
  else used=false
  if(used){e.preventDefault();e.stopPropagation();this.ui()}
 }
 pad(){
  const g=[...(navigator.getGamepads?.()||[])].find(Boolean);if(!g)return 0
  const b=i=>g.buttons[i]?.pressed,edge=i=>b(i)&&!this.padPrev[i]
  if(edge(2))this.toggle()
  if(edge(3))this.setCam(!this.cam)
  if(edge(5)&&this.list){if(!this.d)this.start();const i=this.list.indexOf(this.target);this.target=i<0?this.list[0]:this.list[i+1]||0;this.integral=0;this.ui()}
  if(edge(0)&&!this.d)this.start()
  this.padPrev=g.buttons.map(x=>x.pressed)
  const rt=g.buttons[7]?.value||0
  if(rt>.03||b(0))this.target=0
  return b(0)?1:rt>.03?rt:0
 }
 // The pedal the engine sees this frame.
 pedal(dt){
  const trig=this.pad(),d=this.d
  if(this.blip||trig>=.999)return 1
  if(trig>0)return trig
  if(this.target&&d){
   // RPM hold: a PI governor on the throttle (feeds the same engine model, so it overshoots and hunts like a foot would)
   const p=d.spec,err=(this.target-d.rpm)/p.limit
   if(this.target>=p.limit)return 1
   this.integral=clamp(this.integral+err*dt*2.6,-.4,.6)
   return clamp(.18+err*2.4+this.integral+.32*this.target/p.limit)
  }
  if(this.hold||this.drag)return this.thr
  // spring-loaded: the slider returns to zero when let go
  if(this.thr>0){this.thr=Math.max(0,this.thr-dt*3.2);this.slider.value=Math.round(this.thr*100)}
  return this.thr
 }
 tick(dt){
  const d=this.d
  const pedal=this.pedal(dt)
  if(d){
   const n=Math.max(1,Math.ceil(dt*120)),key={Throttle:performance.now()-this.started<520?0:pedal}
   for(let i=0;i<n;i++)d.step(dt/n,key)
   this.h.sound.update(d,!this.h.muted())
   if(d.limiter)this.limitFlash=.12
  }
  this.limitFlash=Math.max(0,this.limitFlash-dt)
  const rpm=d?d.rpm:0
  this.needle+=(rpm-this.needle)*(1-Math.exp(-dt*38))   // needle inertia
  this.shown=pedal
  this.draw();this.ui(true)
  return d
 }
 ui(light){
  const on=!!this.d
  this.el.classList.toggle('on',on)
  if(!light){
   const ign=this.q('.rv-ign');ign.setAttribute('aria-pressed',on);ign.querySelector('span').textContent=this.starting?'Starting…':on?'Stop':'Start'
   this.q('.rv-hold').setAttribute('aria-pressed',this.hold)
   this.q('.rv-cam').setAttribute('aria-pressed',this.cam)
   this.q('.rv-blip').classList.toggle('on',!!this.blip)
   this.q('.rv-presets').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.rpm===this.target))
  }
  if(!this.drag&&(this.hold||this.target||this.blip))this.slider.value=Math.round((this.target||this.blip?this.shown||0:this.thr)*100)
  this.q('.rv-val').textContent=Math.round((this.shown??this.thr)*100)+'%'
 }
 draw(){
  const g=this.g,W=420,H=330,p=this.spec(),lim=p.limit,max=Math.ceil((lim+400)/1000)*1000
  const cx=W/2,cy=176,R=140,a0=Math.PI*.75,a1=Math.PI*2.25,ang=r=>a0+(a1-a0)*clamp(r/max)
  g.clearRect(0,0,W,H)
  // face
  g.beginPath();g.arc(cx,cy,R+14,0,Math.PI*2);const bg=g.createRadialGradient(cx,cy-40,10,cx,cy,R+14);bg.addColorStop(0,'#1a1f27');bg.addColorStop(1,'#07090c');g.fillStyle=bg;g.fill()
  // red zone from the car's redline (the shift point) to the end of the dial
  const red=lim*.94
  g.lineWidth=13;g.strokeStyle='#d6281f';g.beginPath();g.arc(cx,cy,R-7,ang(red),ang(max));g.stroke()
  g.strokeStyle='#ffb02066';g.beginPath();g.arc(cx,cy,R-7,ang(lim*.82),ang(red));g.stroke()
  // throttle ring
  g.lineWidth=4;g.strokeStyle='#ffffff14';g.beginPath();g.arc(cx,cy,R-24,a0,a1);g.stroke()
  if(this.d){g.strokeStyle='#ff6a3d';g.beginPath();g.arc(cx,cy,R-24,a0,a0+(a1-a0)*clamp(this.d.throttle));g.stroke()}
  // ticks
  g.lineCap='round';g.font='600 23px Digits, Barlow, sans-serif';g.textAlign='center';g.textBaseline='middle'
  for(let r=0;r<=max;r+=500){
   const a=ang(r),maj=r%1000===0,c=Math.cos(a),s=Math.sin(a),r1=R+3,r2=maj?R-18:R-10
   g.strokeStyle=r>=red?'#ff6b5e':'#e9edf2';g.lineWidth=maj?4:2
   g.beginPath();g.moveTo(cx+c*r1,cy+s*r1);g.lineTo(cx+c*r2,cy+s*r2);g.stroke()
   if(maj){g.fillStyle=r>=red?'#ff7b6e':'#e9edf2';g.fillText(r/1000,cx+c*(R-44),cy+s*(R-44))}
  }
  // shift lights
  const fr=this.needle/lim
  for(let i=0;i<7;i++){
   const at=.80+i*.028,lit=fr>=at,col=i<3?'#3cff8f':i<5?'#ffd23c':'#ff3b30'
   g.beginPath();g.arc(cx-60+i*20,cy-52,6.5,0,Math.PI*2);g.fillStyle=lit?(this.limitFlash>0&&(performance.now()/60|0)%2?'#4a9dff':col):'#20252d';g.fill()
  }
  // readout
  g.fillStyle='#ffffff';g.font='700 40px Digits, Barlow, sans-serif';g.fillText(Math.round(this.needle/10)*10,cx,cy+52)
  g.fillStyle='#ffffff80';g.font='600 13px Barlow, sans-serif';g.fillText('RPM ×1000',cx,cy+82)
  g.fillStyle='#ffd778';g.font='600 13px Barlow, sans-serif';g.fillText('LIMIT '+lim.toLocaleString('en-US'),cx,cy+104)
  // needle
  const a=ang(this.needle)
  g.save();g.translate(cx,cy);g.rotate(a);g.fillStyle='#ff3b22';g.shadowColor='#ff3b22aa';g.shadowBlur=14
  g.beginPath();g.moveTo(-16,-4);g.lineTo(R-12,-1.5);g.lineTo(R-12,1.5);g.lineTo(-16,4);g.fill();g.restore()
  g.beginPath();g.arc(cx,cy,11,0,Math.PI*2);g.fillStyle='#22272f';g.fill();g.lineWidth=2;g.strokeStyle='#ffffff30';g.stroke()
 }
 dispose(){this.stop();removeEventListener('keydown',this.keyDown,true);removeEventListener('keyup',this.keyUp,true);this.el.remove()}
}
