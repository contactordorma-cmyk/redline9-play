// Premium garage / showroom: live 3D preview of the selected car with the
// player's figure, customization, performance upgrades, store and wardrobe.
import * as T from './lib/three.module.min.js'
import {GLTFLoader} from './lib/GLTFLoader.js'
import {MeshoptDecoder} from './lib/meshopt_decoder.module.js'
import {playerModel} from './cars.js?v=10'
import {specs,benchmark,meters} from './power.js?v=9'
import {profile,save,spend,commit,custom,upgrades,tuned,UPGRADES,FINISHES,WRAPS,WATCHES,WEAR,CHARACTERS,equipped,watch,character,ACTIONS,binding} from './profile.js?v=9'
import {applyCustom} from './custom.js?v=10'
import {buildFigure,animateFigure} from './figure.js?v=8'
import {drawWatch} from './watches.js?v=8'
const $=id=>document.getElementById(id)
const fmt=n=>Math.floor(n).toLocaleString('en-US')
// Prices of cosmetic changes (PC). Charged only when the change is applied.
const COST={paint:300,finish:{gloss:0,metallic:0,pearl:600,satin:500,matte:700,chrome:2500},wrap:600,vinyl:250,rim:300,caliper:150,glow:900,tint:200,ride:0,splitter:800,wing:1200}
export class Showroom{
 constructor(){
  this.el=$('showroom');this.stageEl=$('srStage');this.tab='paint';this.angle=.7;this.pitch=.18;this.dist=8.6
  $('srClose').onclick=()=>this.close()
  this.el.oncancel=e=>{e.preventDefault();this.close()}
  document.querySelectorAll('#srTabs button').forEach(b=>b.onclick=()=>{this.tab=b.dataset.tab;this.render()})
  this.bench=new Map()
 }
 async open(id,onClose){
  this.id=id;this.onClose=onClose;this.spec=specs[id];this.key=this.spec.key
  this.draft=structuredClone(custom(this.key))
  this.el.showModal();this.render();this.wallet()
  try{await this.init3D();await this.loadCar(id);this.loop()}
  catch(e){console.warn(e);this.stageEl.innerHTML='<p class="sr-no3d">3D preview needs WebGL. Changes still apply and appear in 3D driving mode.</p>'}
 }
 close(){
  cancelAnimationFrame(this.raf);this.raf=0;this.el.close();this.onClose?.()
 }
 wallet(){$('srWallet').innerHTML='<b>'+fmt(profile.pc)+'</b> PC';const w=$('wallet');if(w)w.innerHTML='<b>'+fmt(profile.pc)+'</b> PC'}
 async init3D(){
  if(this.renderer)return
  const r=this.renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
  r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.05
  this.stageEl.innerHTML='';this.stageEl.append(r.domElement)
  const s=this.scene=new T.Scene();s.background=new T.Color(0x0c0d10);s.fog=new T.Fog(0x0c0d10,14,30)
  this.camera=new T.PerspectiveCamera(32,1,.1,60)
  // Polished concrete floor, light coves and a backdrop wall: a premium private garage.
  const floor=new T.Mesh(new T.CircleGeometry(16,64),new T.MeshStandardMaterial({color:0x1b1d21,roughness:.32,metalness:.25}))
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;s.add(floor)
  const ring=new T.Mesh(new T.RingGeometry(3.9,4.02,96),new T.MeshBasicMaterial({color:0xd8c49a}));ring.rotation.x=-Math.PI/2;ring.position.y=.003;s.add(ring)
  const wall=new T.Mesh(new T.CylinderGeometry(15,15,7,64,1,true,Math.PI*.6,Math.PI*.8),new T.MeshStandardMaterial({color:0x15161a,roughness:.85,side:T.BackSide}))
  wall.position.y=3.5;s.add(wall)
  for(let i=0;i<9;i++){
   const a=Math.PI*.62+i*Math.PI*.76/8,strip=new T.Mesh(new T.BoxGeometry(.05,5.2,.05),new T.MeshBasicMaterial({color:0xfff1da}))
   strip.position.set(Math.cos(a)*14.8,2.9,Math.sin(a)*14.8);s.add(strip)
  }
  for(let i=0;i<5;i++){const bar=new T.Mesh(new T.BoxGeometry(5.6,.04,.16),new T.MeshBasicMaterial({color:0xffffff}));bar.position.set(0,5.4,-2.4+i*1.2);s.add(bar)}
  s.add(new T.HemisphereLight(0xdfe8ff,0x202024,.9))
  const key=new T.SpotLight(0xffffff,140,22,.55,.6,1.4);key.position.set(0,7.5,1.5);key.castShadow=true;key.shadow.mapSize.set(2048,2048);s.add(key,key.target)
  const rim=new T.DirectionalLight(0xbfd6ff,1.4);rim.position.set(-6,3,-5);s.add(rim)
  const warm=new T.DirectionalLight(0xffe2c0,1.1);warm.position.set(6,2.5,4);s.add(warm)
  const pm=new T.PMREMGenerator(r),env=new T.Scene()
  env.add(new T.Mesh(new T.SphereGeometry(10,32,16),new T.MeshBasicMaterial({color:0x2a2c31,side:T.BackSide})))
  for(let i=0;i<6;i++){const p=new T.Mesh(new T.PlaneGeometry(6,.6),new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide}));p.position.set(0,8.5,-5+i*2);p.rotation.x=Math.PI/2;env.add(p)}
  const side=new T.Mesh(new T.PlaneGeometry(12,3),new T.MeshBasicMaterial({color:0x8a8f99,side:T.DoubleSide}));side.position.set(-9,2,0);side.rotation.y=Math.PI/2;env.add(side)
  s.environment=pm.fromScene(env,.03).texture
  this.cars=new Map()
  // orbit
  const el=r.domElement;let drag=null
  el.onpointerdown=e=>{drag=[e.clientX,e.clientY];el.setPointerCapture(e.pointerId)}
  el.onpointermove=e=>{if(!drag)return;this.angle-=(e.clientX-drag[0])*.008;this.pitch=Math.max(.02,Math.min(.75,this.pitch+(e.clientY-drag[1])*.004));drag=[e.clientX,e.clientY]}
  el.onpointerup=el.onlostpointercapture=()=>drag=null
  el.onwheel=e=>{e.preventDefault();this.dist=Math.max(5,Math.min(13,this.dist+e.deltaY*.005))}
  new ResizeObserver(()=>this.resize()).observe(this.stageEl)
  this.figures=new T.Group();s.add(this.figures);this.dressFigure()
 }
 resize(){
  if(!this.renderer)return
  const w=this.stageEl.clientWidth,h=this.stageEl.clientHeight;if(!w||!h)return
  this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix()
 }
 dressFigure(){
  if(!this.figures)return
  this.figures.clear()
  const ch=character(),outfit={top:equipped('top'),cap:equipped('cap'),shades:equipped('shades'),chain:equipped('chain'),watch:watch()}
  const place=(x,z,r)=>{const f=buildFigure(ch,outfit);f.position.set(x,0,z);f.rotation.y=r;this.figures.add(f)}
  const W=(this.spec?.width||2)*.5
  place(W+1.15,.6,-1.15);if(ch.pair)place(W+1.55,-.45,-1.35)
 }
 async loadCar(id){
  if(!this.cars.has(id)){
   const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(specs[id].glb+'.glb?v=10')
   const car=playerModel(gltf.scene,id);this.cars.set(id,car)
  }
  if(this.car)this.scene.remove(this.car.root)
  this.car=this.cars.get(id);this.scene.add(this.car.root);this.car.root.rotation.y=0
  applyCustom(this.car,this.draft,id);this.resize()
 }
 loop(){
  const t0=performance.now()
  const step=now=>{
   if(!this.el.open)return
   const t=(now-t0)/1000
   this.car?.update({time:t,steer:Math.sin(t*.4)*.2,spin:0,roll:0,pitch:0,heave:0,flash:0,burst:0,braking:false,lights:true,speed:0})
   for(const f of this.figures.children)animateFigure(f,t)
   const c=this.camera;c.position.set(Math.sin(this.angle)*this.dist*Math.cos(this.pitch),.6+this.dist*Math.sin(this.pitch),Math.cos(this.angle)*this.dist*Math.cos(this.pitch))
   c.lookAt(0,.62,0);this.renderer.render(this.scene,c)
   this.raf=requestAnimationFrame(step)
  }
  this.raf=requestAnimationFrame(step)
 }
 preview(){if(this.car)applyCustom(this.car,this.draft,this.id)}
 costOf(){
  const a=custom(this.key),b=this.draft;let n=0
  if(a.paint!==b.paint)n+=COST.paint
  if(a.finish!==b.finish)n+=COST.finish[b.finish]||0
  if(a.wrap!==b.wrap||a.wrapColor!==b.wrapColor&&b.wrap!=='none')n+=b.wrap==='none'?0:COST.wrap
  if(a.number!==b.number||a.side!==b.side||a.sideColor!==b.sideColor||a.sideAt!==b.sideAt||a.sideSize!==b.sideSize)n+=(b.number||b.side)?COST.vinyl:0
  if(a.rim!==b.rim)n+=COST.rim
  if(a.caliper!==b.caliper)n+=COST.caliper
  if(a.glow!==b.glow&&b.glow)n+=a.glow?150:COST.glow
  if(a.tint!==b.tint)n+=COST.tint
  if(a.splitter!==b.splitter&&b.splitter)n+=COST.splitter
  if(a.wing!==b.wing&&b.wing)n+=COST.wing
  return n
 }
 metersHTML(){
  const key=this.key,u=JSON.stringify(profile.up[key]||{})
  let m=this.bench.get(key+u)
  if(!m){const stock=meters(benchmark(structuredClone(specs[this.id]))),now=meters(benchmark(tuned(specs[this.id])));m={stock,now};this.bench.set(key+u,m)}
  return '<div class="meters">'+Object.keys(m.now).map(k=>'<div><span>'+k+'</span><i><b style="width:'+m.stock[k]+'%"></b><em style="width:'+Math.max(0,m.now[k]-m.stock[k])+'%;left:'+m.stock[k]+'%"></em></i><strong>'+m.now[k]+'</strong></div>').join('')+'<small>0–100 scale from simulated runs using the game physics. Gold = upgrade gain.</small></div>'
 }
 render(){
  document.querySelectorAll('#srTabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===this.tab))
  $('srTitle').textContent=this.spec?this.spec.badge+' '+this.spec.label:''
  const P=$('srPanel'),d=this.draft,tab=this.tab
  const color=(label,k,def)=>`<label class="row">${label}<span><input type="color" data-k="${k}" value="${d[k]||def}"><input type="text" data-hex="${k}" value="${d[k]||''}" placeholder="factory" maxlength="7"><button data-clear="${k}">Factory</button></span></label>`
  let h=''
  if(tab==='paint'){
   h+=color('Paint colour','paint','#8a8f99')
   h+='<div class="row">Finish<span class="chips">'+FINISHES.map(f=>`<button data-set="finish" data-v="${f}" aria-pressed="${d.finish===f}">${f}${COST.finish[f]?' · '+COST.finish[f]:''}</button>`).join('')+'</span></div>'
   h+='<div class="swatches">'+['#e9ecef','#0d0e10','#b4101a','#ff6a00','#f2c500','#0f6b3c','#1446a0','#5bc0eb','#6b3fa0','#c0c4c9','#3b3f45','#d4af37'].map(c=>`<button style="background:${c}" data-set="paint" data-v="${c}" aria-label="${c}"></button>`).join('')+'</div>'
  }else if(tab==='wrap'){
   h+='<div class="row">Wrap<span class="chips">'+WRAPS.map(w=>`<button data-set="wrap" data-v="${w}" aria-pressed="${d.wrap===w}">${w}</button>`).join('')+'</span></div>'
   h+=color('Wrap colour','wrapColor','#111111')
   h+='<h4>Vinyl editor</h4><label class="row">Race number<input type="text" data-text="number" maxlength="3" value="'+(d.number||'')+'"></label>'
   h+='<label class="row">Side text<input type="text" data-text="side" maxlength="18" value="'+(d.side||'').replace(/"/g,'')+'"></label>'
   h+=color('Vinyl colour','sideColor','#ffffff')
   h+=`<label class="row">Position<input type="range" min=".2" max=".8" step=".01" data-num="sideAt" value="${d.sideAt}"></label><label class="row">Size<input type="range" min=".5" max="1.6" step=".01" data-num="sideSize" value="${d.sideSize}"></label>`
  }else if(tab==='wheels'){
   h+=color('Rim colour','rim','#202226')+color('Caliper colour','caliper','#c8102e')+color('Underglow','glow','#00b7ff')
   h+=`<label class="row">Window tint<input type="range" min="0" max="1" step=".01" data-num="tint" value="${d.tint}"></label>`
  }else if(tab==='body'){
   const susp=(profile.up[this.key]||{}).suspension||0
   h+=`<label class="row">Ride height (lowered ${Math.round(d.ride*12)} mm)<input type="range" min="0" max="${susp+1}" step="1" data-num="ride" value="${d.ride}"></label><p class="hint">Deeper drops unlock with suspension upgrades.</p>`
   h+=`<label class="row"><span>Carbon splitter & skirts · ${COST.splitter} PC</span><input type="checkbox" data-bool="splitter" ${d.splitter?'checked':''}></label>`
   h+=this.spec.activeWing?'<p class="hint">The Jesko keeps its active swan-neck wing.</p>':`<label class="row"><span>GT wing · ${COST.wing} PC</span><input type="checkbox" data-bool="wing" ${d.wing?'checked':''}></label>`
  }
  if(['paint','wrap','wheels','body'].includes(tab)){
   const cost=this.costOf()
   h+=`<div class="apply"><button class="primary" id="srApply" ${cost>profile.pc?'disabled':''}>${cost?'Apply · '+fmt(cost)+' PC':'Apply'}</button><button id="srRevert">Revert</button><button id="srReset">Factory spec</button></div>`
   if(cost>profile.pc)h+='<p class="hint">Earn Pass Credits on the road: overtakes, near misses and drifts.</p>'
  }
  if(tab==='perf'){
   const up=upgrades(this.key)
   h+=this.metersHTML()
   for(const [k,u] of Object.entries(UPGRADES)){
    const lvl=up[k]||0,owned=up[k+'Max']||lvl
    h+=`<div class="upg"><div><b>${k==='boost'&&!this.spec.boost?'Intake':u.name}</b><small>${u.stages[lvl]}</small></div><span>`+u.stages.map((s,i)=>`<button data-up="${k}" data-lv="${i}" aria-pressed="${lvl===i}" ${i>owned&&u.cost[i]>profile.pc?'disabled':''} title="${s}">${i===0?'Stock':i<=owned?'Owned':fmt(u.cost[i])}</button>`).join('')+'</span></div>'
   }
   h+='<p class="hint">Upgrades change the physics values (torque, boost, grip, brakes, springs, mass, shift time). Exhaust stages also change loudness and pops.</p>'
  }
  if(tab==='watch'){
   h+='<div class="store">'+WATCHES.map(w=>{const own=profile.owned.watch.includes(w.id),eq=profile.equip.watch===w.id
    return `<div class="item"><canvas data-watch="${w.id}" width="160" height="160"></canvas><b>${w.name}</b><small>${w.maker} · ${w.note}</small><button data-buy="watch" data-id="${w.id}" ${!own&&w.price>profile.pc?'disabled':''}>${eq?'Wearing':own?'Wear':fmt(w.price)+' PC'}</button></div>`}).join('')+'</div><p class="hint">Original designs by fictional makers. The watch you wear shows on your wrist in the cockpit.</p>'
  }
  if(tab==='wear'){
   for(const slot of ['top','cap','shades','chain']){
    h+='<h4>'+{top:'Tops',cap:'Caps',shades:'Eyewear',chain:'Jewellery'}[slot]+'</h4><div class="chips wrap">'+WEAR.filter(w=>w.slot===slot).map(w=>{const own=profile.owned.wear.includes(w.id),eq=profile.equip[slot]===w.id
     return `<button data-buy="wear" data-id="${w.id}" aria-pressed="${eq}" ${!own&&w.price>profile.pc?'disabled':''}>${w.color?`<i style="background:${w.color}"></i>`:''}${w.name}${own?'':' · '+fmt(w.price)}</button>`}).join('')+'</div>'
   }
  }
  if(tab==='driver'){
   h+='<div class="chips wrap">'+CHARACTERS.map(c=>`<button data-char="${c.id}" aria-pressed="${profile.character===c.id}">${c.name}</button>`).join('')+'</div>'
   h+='<p class="hint">Interim figures. The STL models and reference sheets for JayZ, Twins and Lacey were not included with this build; drop them in and they replace these placeholders.</p>'
   const L=profile.lifetime
   h+='<h4>Career</h4><div class="career">'+[['Pass Credits',fmt(profile.pc)],['Lifetime earned',fmt(profile.earned)],['Passes',fmt(L.passes)],['High-speed passes',fmt(L.highSpeed)],['Near misses',fmt(L.nearMiss)],['Exceptional',fmt(L.exceptional)],['Drifts',fmt(L.drifts)],['Runs',fmt(L.runs)],['Personal bests',fmt(L.pbs)]].map(([a,b])=>`<div><span>${a}</span><b>${b}</b></div>`).join('')+'</div>'
  }
  P.innerHTML=h
  P.querySelectorAll('canvas[data-watch]').forEach(cv=>{const w=WATCHES.find(x=>x.id===cv.dataset.watch),c=cv.getContext('2d');drawWatch(c,w,80,80,44)})
  this.bind(P)
 }
 bind(P){
  const d=this.draft,re=()=>{this.preview();this.render()}
  P.querySelectorAll('[data-k]').forEach(i=>i.oninput=()=>{d[i.dataset.k]=i.value;this.preview();const t=P.querySelector(`[data-hex="${i.dataset.k}"]`);if(t)t.value=i.value})
  P.querySelectorAll('[data-k]').forEach(i=>i.onchange=re)
  P.querySelectorAll('[data-hex]').forEach(i=>i.onchange=()=>{const v=i.value.trim();if(/^#?[0-9a-f]{6}$/i.test(v)){d[i.dataset.hex]=v[0]==='#'?v:'#'+v;re()}else if(!v){d[i.dataset.hex]=null;re()}})
  P.querySelectorAll('[data-clear]').forEach(b=>b.onclick=()=>{d[b.dataset.clear]=null;re()})
  P.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>{d[b.dataset.set]=b.dataset.v;re()})
  P.querySelectorAll('[data-text]').forEach(i=>i.onchange=()=>{d[i.dataset.text]=i.value;re()})
  P.querySelectorAll('[data-num]').forEach(i=>{i.oninput=()=>{d[i.dataset.num]=+i.value;this.preview()};i.onchange=re})
  P.querySelectorAll('[data-bool]').forEach(i=>i.onchange=()=>{d[i.dataset.bool]=i.checked;re()})
  const apply=$('srApply')
  if(apply)apply.onclick=()=>{const n=this.costOf();if(n&&!spend(n))return;profile.cust[this.key]=structuredClone(d);commit();this.wallet();this.render()}
  if($('srRevert'))$('srRevert').onclick=()=>{this.draft=structuredClone(custom(this.key));this.preview();this.render()}
  if($('srReset'))$('srReset').onclick=()=>{const saved=profile.cust[this.key];delete profile.cust[this.key];this.draft=structuredClone(custom(this.key));profile.cust[this.key]=saved;this.preview();this.render()}
  P.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{
   const up=upgrades(this.key),k=b.dataset.up,lv=+b.dataset.lv,owned=up[k+'Max']||up[k]||0
   if(lv>owned){if(!spend(UPGRADES[k].cost[lv]))return;up[k+'Max']=lv}
   up[k]=lv;commit();this.wallet();this.render()
  })
  P.querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>{
   const kind=b.dataset.buy,id=b.dataset.id,list=kind==='watch'?WATCHES:WEAR,item=list.find(x=>x.id===id)
   const owned=profile.owned[kind]
   if(!owned.includes(id)){if(!spend(item.price))return;owned.push(id)}
   profile.equip[kind==='watch'?'watch':item.slot]=id;commit();this.wallet();this.dressFigure();this.render()
  })
  P.querySelectorAll('[data-char]').forEach(b=>b.onclick=()=>{profile.character=b.dataset.char;commit();this.dressFigure();this.render()})
 }
}

// Key binding editor for the Controls panel.
export function bindingEditor(el,changed){
 const draw=()=>{
  el.innerHTML=ACTIONS.map(([a,label])=>`<div>${label}<button data-bind="${a}">${(binding(a)||'').replace(/^Key/,'').replace('Space','Space')}</button></div>`).join('')+'<div>Controller handbrake<button id="padHB">'+['A / Cross','B / Circle','X / Square','Y / Triangle'][profile.pad.handbrake]+'</button></div><div><button id="bindReset">Reset bindings</button></div>'
  el.querySelectorAll('[data-bind]').forEach(b=>b.onclick=()=>{
   b.textContent='Press a key…';b.classList.add('listen')
   const take=e=>{e.preventDefault();e.stopPropagation();window.removeEventListener('keydown',take,true)
    if(e.code!=='Escape'){for(const [a] of ACTIONS)if(binding(a)===e.code&&a!==b.dataset.bind)profile.bind[a]=binding(b.dataset.bind);profile.bind[b.dataset.bind]=e.code;save()}
    draw();changed?.()}
   window.addEventListener('keydown',take,true)
  })
  el.querySelector('#padHB').onclick=()=>{profile.pad.handbrake=(profile.pad.handbrake+1)%4;save();draw()}
  el.querySelector('#bindReset').onclick=()=>{profile.bind={};save();draw();changed?.()}
 }
 draw()
}
