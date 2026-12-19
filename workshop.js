// Garage 2.0: the workshop. A full-screen private garage (garage-env.js) with a
// cinematic camera, a live preview of every change on the car (mods.js), an
// itemised receipt that charges only on Purchase & Apply (shop.js), the
// performance dyno, saved builds, the livery studio and the driver wardrobe.
import * as T from './lib/three.module.min.js'
import {GLTFLoader} from './lib/GLTFLoader.js'
import {MeshoptDecoder} from './lib/meshopt_decoder.module.js'
import {playerModel} from './cars.js?v=12'
import {look} from './paint.js?v=2'
import {specs,benchmark,meters} from './power.js?v=10'
import {profile,commit,spend,owns,parts,tuned,WATCHES,WEAR,CHARACTERS,equipped,watch,character} from './profile.js?v=9'
import {buildGarage,CameraRig} from './garage-env.js?v=1'
import {applyBuild,carMetrics,buildState} from './mods.js?v=3'
import * as S from './shop.js?v=2'
import {RARITY_BY,rarityOf,PERF,PERF_ORDER,bodyParts,BODY_SLOTS,SLOT_NAME,GLOW_MODES,SERVICE,FINISH_LIST,PANELS,GATES} from './catalog.js?v=1'
import {WHEELS,WHEEL_FINISHES,WHEEL_FAMILIES,BRAKE_CALIPERS,BRAKE_ROTORS,buildWheel} from './wheels.js?v=1'
import {WRAP_LIST,WRAPS_BY_ID,wrapPreviewCSS} from './wraps.js?v=1'
import {mountLiveryEditor,silhouetteFromObject,liveryCost,newLivery,LIVERY_PRESETS,presetLivery} from './livery.js?v=1'
import {masteryLevel,masteryProgress,ACHIEVEMENTS,builds,newBuild,useBuild,renameBuild,deleteBuild,saveBuild,levelProgress,checkAchievements} from './economy.js?v=1'
import {toast,celebrateUnlock} from './hud-combo.js?v=2'
import {buildFigure,animateFigure} from './figure.js?v=8'
import {drawWatch} from './watches.js?v=8'

S.setAchievementNames(ACHIEVEMENTS)
const fmt=n=>Math.floor(n).toLocaleString('en-US')
const ESC=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const clone=o=>structuredClone(o)
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const ML=key=>masteryLevel(key)
const svg=(d,cls='')=>`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`

// Garage lighting presets (key light, other spots, ambient, exposure, reflections; optional tint or colours).
const LIGHTS=[
 {id:'workshop',name:'Workshop',key:1,spot:1,hemi:1,exp:1,env:1},
 {id:'showroom',name:'Showroom',key:1.35,spot:1.2,hemi:1.5,exp:1.1,env:1.2},
 {id:'golden',name:'Golden hour',key:.95,spot:.9,hemi:.85,exp:1.02,env:.85,tint:0xffad66,hemiTint:0xffd7b0},
 {id:'night',name:'Night shift',key:.3,spot:.32,hemi:.4,exp:.85,env:.42,tint:0x93b4ff},
 {id:'neon',name:'Neon',key:.25,spot:1.4,hemi:.32,exp:.92,env:.5,colors:[0xff2bd6,0x22d3ff]}
]
const ICON={
 paint:'M4 20l5-5M8 11l5 5M13 3l8 8-7 7-8-8z',wrap:'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',livery:'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
 wheels:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v6m0 6v6M3 12h6m6 0h6',
 brakes:'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM16 4.5l3.5 3.5-2 4',
 stance:'M3 20h18M7 4v9m-3-3 3 3 3-3M17 4v9m-3-3 3 3 3-3',body:'M2 15l2.5-5H8l2-3h6l4 4h2v4H2zM6.5 17a1.5 1.5 0 1 0 0-.1M17.5 17a1.5 1.5 0 1 0 0-.1',
 lights:'M12 2v3M4.2 5.2l2 2M19.8 5.2l-2 2M8 14a4 4 0 1 1 8 0c0 2-1.5 2.6-1.5 5h-5C9.5 16.6 8 16 8 14zM10 22h4',
 perf:'M3.5 17a8.5 8.5 0 1 1 17 0M12 17l5-6M7 17h0M17 17h0',builds:'M4 5h16v4H4zM4 11h16v4H4zM4 17h10',
 life:'M12 3a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM4.5 21c0-4.2 3.4-7.5 7.5-7.5s7.5 3.3 7.5 7.5',
 lock:'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z',check:'M5 12.5l4.5 4.5L19 7.5',spin:'M20 12a8 8 0 1 1-3-6.2M20 4v5h-5',orbit:'M12 5c5 0 9 3.1 9 7s-4 7-9 7-9-3.1-9-7 4-7 9-7zM12 9v6',
 left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',close:'M6 6l12 12M18 6L6 18',bolt:'M13 2L4 14h7l-1 8 9-12h-7z'
}
const CATS=[
 {id:'paint',name:'Paint',shot:'overview',sub:'Colour, finish, panels and glass'},
 {id:'wrap',name:'Wraps',shot:'overview',sub:'34 wraps from Common to Prestige'},
 {id:'livery',name:'Livery',shot:'side',sub:'Vinyl studio: decals, text, numbers'},
 {id:'wheels',name:'Wheels',shot:'wheel',sub:'55 designs, sizes, finishes and tyres'},
 {id:'brakes',name:'Brakes',shot:'wheel',sub:'Stopping power, calipers and rotors'},
 {id:'stance',name:'Stance',shot:'front',sub:'Suspension, ride height, camber, track'},
 {id:'body',name:'Body kit',shot:'overview',sub:'Parts made for this car'},
 {id:'lights',name:'Lighting',shot:'underglow',sub:'Underglow, interior, headlights, plate'},
 {id:'perf',name:'Performance',short:'Tuning',shot:'dyno',sub:'Engine, drivetrain and chassis parts'},
 {id:'builds',name:'Builds',shot:'overview',sub:'Saved setups for this car'},
 {id:'life',name:'Driver',shot:'side',sub:'Character, watches and wear'}
]
const SHOTS=[['overview','Overview'],['front','Front'],['rear','Rear'],['side','Side'],['wheel','Wheel'],['interior','Cabin'],['top','Top'],['exhaust','Exhaust'],['underglow','Low']]
const SLOT_SHOT={front:'front',rear:'rear',skirts:'side',spoiler:'spoiler',wing:'spoiler',hood:'engine',roof:'top',vents:'engine',fenders:'overview',widebody:'overview',aero:'overview',mirrors:'front',grille:'front',tips:'exhaust'}
const PAINT=['#f4f4f2','#d9dbdd','#9aa0a6','#4a4f55','#16181b','#050506','#c8102e','#8b0a14','#ff5a1f','#ffb000','#f2d33a','#9bd636','#0f7a43','#0b4a3a','#11c6a8','#0aa2e0','#1446a0','#0b1f4f','#6b3fa0','#d6336c','#b08d57','#7a5230','#e7c9a9','#ff8fb1']
const NEON=['#00b7ff','#00ffa3','#7dff3a','#ffe600','#ff8a00','#ff2d55','#ff2bd6','#9b5cff','#ffffff']
const CALIPER_COL=['#c8102e','#ffb000','#f2d33a','#11c6a8','#1446a0','#0aa2e0','#ff5a1f','#ff2bd6','#9bd636','#f4f4f2','#16181b','#b08d57']
const FINISH_CSS={
 factory:'linear-gradient(135deg,#565b62,#1c1e22)',
 gloss:'linear-gradient(160deg,#fff9 0%,#fff1 30%,#0000 46%,#0006 100%),var(--c)',
 metallic:'radial-gradient(circle at 30% 25%,#fff8,#fff0 40%),repeating-conic-gradient(#fff2 0 3deg,#0001 3deg 7deg),var(--c)',
 satin:'linear-gradient(160deg,#fff4 0%,#fff0 45%,#0005 100%),var(--c)',
 matte:'linear-gradient(160deg,#ffffff12,#0003),var(--c)',
 pearl:'linear-gradient(120deg,#fff6,#bde3ff55 30%,#ffd0f455 55%,#0004),var(--c)',
 brushed:'repeating-linear-gradient(90deg,#fff1 0 1px,#0001 1px 3px),linear-gradient(160deg,#e9ecef,#7d838b)',
 chrome:'linear-gradient(180deg,#fff 0%,#c8ccd2 35%,#30343a 50%,#a9aeb5 70%,#fff 100%)',
 shift:'linear-gradient(120deg,var(--c),var(--c2))',
 gold:'linear-gradient(180deg,#fff4c4 0%,#e8b54e 35%,#6b4a12 52%,#d9a945 72%,#fff0b3 100%)',
 rosegold:'linear-gradient(180deg,#ffe4da 0%,#e7a58f 35%,#6e3a2c 52%,#d08c76 72%,#ffe0d4 100%)',
 carbon:'repeating-linear-gradient(45deg,#1b1d20 0 4px,#2c2f33 4px 8px),#111'
}
const WHEEL_LIP_FAMILIES=new Set(['Deep-dish','Three-piece','Chrome','Luxury','Exclusive'])

// Mastery 5 reward: a car-exclusive livery (free to apply once earned).
function masteryLivery(spec){
 const L=(o)=>({opacity:1,rot:0,mirror:true,...o})
 return {version:1,layers:[
  L({id:'MS-1',decal:'lemans',view:'top',x:.5,y:.5,scale:1.04,sy:.32,color:'#c9a54c',color2:'#111216',mirror:false}),
  L({id:'MS-2',decal:'pinstripe',view:'side',x:.53,y:.2,scale:.8,sy:1.3,color:'#c9a54c',color2:'#111216'}),
  L({id:'MS-3',text:{value:(spec.short||spec.label).toUpperCase(),font:'Race',weight:900,italic:true},view:'side',x:.56,y:.66,scale:.34,color:'#e8c977'}),
  L({id:'MS-4',decal:'num-roundel',view:'side',x:.3,y:.44,scale:.12,color:'#111216',color2:'#e8c977',text:{value:'10'}})
 ]}
}
const MASTERY_LABEL=id=>'Mastery '+S.MASTERY_ITEM[id]

// ---------- tiny UI builders ----------
const rarityOf2=(price,r)=>r||rarityOf(price)
function priceTag(price,own,{free='Included'}={}){
 if(own)return '<em class="own">'+svg(ICON.check)+'Owned</em>'
 if(!price)return '<em class="free">'+free+'</em>'
 return '<em>'+fmt(price)+' RT</em>'
}
function card({act='set',data={},on=false,name,sub='',price=0,own=false,rarity,lock=null,style='',thumb='',badge='',free}){
 const r=rarityOf2(price,rarity),attrs=Object.entries(data).map(([k,v])=>`data-${k}="${ESC(v)}"`).join(' ')
 return `<button class="ws-card r-${r}${on?' on':''}${lock?' locked':''}" data-act="${act}" ${attrs} aria-pressed="${on}">`+
  (thumb||style?`<i class="ws-thumb" style="${ESC(style)}">${thumb}</i>`:'')+
  `<span class="ws-cn"><b>${ESC(name)}</b>${sub?`<small>${ESC(sub)}</small>`:''}</span>`+
  `<span class="ws-cp"><i class="ws-rar">${RARITY_BY[r]?.name||''}</i>${lock?`<em class="lk">${svg(ICON.lock)}${ESC(lock)}</em>`:priceTag(price,own,{free})}</span>${badge}</button>`
}
const sec=(title,body,{note='',right='',cls=''}={})=>`<section class="ws-sec ${cls}"><h4><span>${title}</span>${right}</h4>${body}${note?`<p class="ws-note">${note}</p>`:''}</section>`
function swatches(f,cur,list,{none=false,noneLabel='Factory'}={}){
 return `<div class="ws-sws">`+(none?`<button class="ws-sw none${cur?'':' on'}" data-act="set" data-f="${f}" data-v="" title="${noneLabel}">${noneLabel}</button>`:'')+
  list.map(c=>`<button class="ws-sw${c===cur?' on':''}" style="--c:${c}" data-act="set" data-f="${f}" data-v="${c}" aria-label="${c}"></button>`).join('')+
  `<label class="ws-sw pick${cur&&!list.includes(cur)?' on':''}" style="--c:${cur||'#888888'}" title="Custom colour"><input type="color" data-f="${f}" value="${cur||'#888888'}"></label></div>`
}
function slider(f,label,v,min,max,step,show,{disabled=false,hint=''}={}){
 const pct=((v-min)/(max-min||1)*100).toFixed(1)
 return `<label class="ws-sl${disabled?' off':''}"><span>${label}<output data-out="${f}">${show(v)}</output></span><input type="range" data-f="${f}" min="${min}" max="${max}" step="${step}" value="${v}" style="--p:${pct}%" ${disabled?'disabled':''}>${hint?`<small>${hint}</small>`:''}</label>`
}
function toggle(f,label,on,{price='',disabled=false}={}){
 return `<label class="ws-tg${disabled?' off':''}"><span>${label}${price?`<em>${price}</em>`:''}</span><input type="checkbox" data-f="${f}" ${on?'checked':''} ${disabled?'disabled':''}><i></i></label>`
}
const chips=(f,cur,list)=>`<div class="ws-chips">${list.map(([v,n])=>`<button data-act="set" data-f="${f}" data-v="${ESC(v)}" aria-pressed="${String(v)===String(cur)}">${n}</button>`).join('')}</div>`
function getPath(o,p){return p.split('.').reduce((a,k)=>a?.[k],o)}
function setPath(o,p,v){const k=p.split('.'),last=k.pop();let t=o;for(const x of k)t=t[x]??={};t[last]=v}

// ---------- dyno ----------
function dynoCurve(p){
 const tt=!!p.boost,mix=p.boostMix??.57,pts=[]
 for(let i=0;i<=56;i++){
  const rpm=p.idle+(p.limit-p.idle)*i/56,r=rpm/p.limit,idx=Math.min(8,Math.floor(r*9)),c=p.curve[idx]+(p.curve[idx+1]-p.curve[idx])*(r*9-idx)
  const nm=p.nm*c*(tt?mix+(1-mix)*clamp((r-.2)*2.25,0,1):1)
  pts.push({rpm,nm,hp:nm*rpm/7121})
 }
 return pts
}
function drawDyno(g,W,H,{stock,now,next},o={}){
 const pad={l:46*(o.k||1),r:46*(o.k||1),t:28*(o.k||1),b:26*(o.k||1)},k=o.k||1
 g.save();g.clearRect(0,0,W,H)
 const bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#0d1117');bg.addColorStop(1,'#07090c');g.fillStyle=bg;g.fillRect(0,0,W,H)
 const all=[stock,now,next].filter(Boolean),maxR=Math.max(...all.flatMap(c=>c.map(p=>p.rpm)))
 // Power curves are scaled so the factory curve peaks at the factory rating; gains stay proportional to the physics.
 const sc=o.hpScale||1,maxHp=Math.max(...all.flatMap(c=>c.map(p=>p.hp*sc)))*1.08,maxNm=Math.max(...all.flatMap(c=>c.map(p=>p.nm)))*1.08
 const X=r=>pad.l+(W-pad.l-pad.r)*r/maxR,YH=v=>H-pad.b-(H-pad.t-pad.b)*v/maxHp,YN=v=>H-pad.b-(H-pad.t-pad.b)*v/maxNm
 g.strokeStyle='#ffffff14';g.lineWidth=1*k;g.font=`${10*k}px Digits,Barlow,sans-serif`;g.fillStyle='#ffffff70'
 for(let i=0;i<=4;i++){const y=pad.t+(H-pad.t-pad.b)*i/4;g.beginPath();g.moveTo(pad.l,y);g.lineTo(W-pad.r,y);g.stroke()}
 for(let r=1000;r<maxR;r+=1000){const x=X(r);g.beginPath();g.moveTo(x,pad.t);g.lineTo(x,H-pad.b);g.stroke();g.fillText(String(r/1000),x-3*k,H-pad.b+14*k)}
 g.fillText('RPM ×1000',W-pad.r-46*k,H-6*k)
 g.textAlign='right';g.fillStyle='#ffd778b0';g.fillText(Math.round(maxHp/1.08)+' hp',pad.l-6*k,pad.t+8*k)
 g.textAlign='left';g.fillStyle='#5fd0ffb0';g.fillText(Math.round(maxNm/1.08)+' Nm',W-pad.r+6*k,pad.t+8*k)
 const line=(c,f,Y,col,w,dash)=>{g.setLineDash(dash||[]);g.strokeStyle=col;g.lineWidth=w*k;g.beginPath();c.forEach((p,i)=>{const x=X(p.rpm),y=Y(f(p));i?g.lineTo(x,y):g.moveTo(x,y)});g.stroke();g.setLineDash([])}
 if(stock){line(stock,p=>p.hp*sc,YH,'#ffffff40',1.4,[4*k,4*k]);line(stock,p=>p.nm,YN,'#ffffff30',1.4,[4*k,4*k])}
 if(now){line(now,p=>p.hp*sc,YH,'#ffd778',2.6);line(now,p=>p.nm,YN,'#5fd0ff',2.2)}
 if(next&&!same(next,now)){line(next,p=>p.hp*sc,YH,'#ff6a3d',2.6,[7*k,4*k]);line(next,p=>p.nm,YN,'#b07dff',2.2,[7*k,4*k])}
 const peak=c=>Math.max(...c.map(p=>p.hp*sc)),pk=c=>Math.max(...c.map(p=>p.nm))
 g.font=`${(o.big?15:12)*k}px Digits,Barlow,sans-serif`;g.fillStyle='#fff'
 const lbl=[['FACTORY',stock,'#ffffff90'],['FITTED',now,'#ffd778'],next&&!same(next,now)?['PREVIEW',next,'#ff6a3d']:null].filter(Boolean)
 let x=pad.l+4*k
 for(const [n,c,col] of lbl){const t=`${n} ${Math.round(peak(c))} hp · ${Math.round(pk(c))} Nm`;g.fillStyle=col;g.fillText(t,x,pad.t-10*k);x+=g.measureText(t).width+18*k}
 g.restore()
}

// ---------- wheel thumbnails (second tiny renderer, so tone mapping matches) ----------
class Thumbs{
 constructor(){this.map=new Map();this.queue=[];this.r=null;this.waiting=new Set()}
 init(){
  if(this.r)return
  const r=this.r=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setSize(168,168,false);r.setPixelRatio(1)
  r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.1
  const s=this.scene=new T.Scene(),env=new T.Scene()
  env.add(new T.Mesh(new T.SphereGeometry(10,24,12),new T.MeshBasicMaterial({color:0x30333a,side:T.BackSide})))
  for(let i=0;i<5;i++){const p=new T.Mesh(new T.PlaneGeometry(6,.7),new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide}));p.position.set(-1+i*.6,7,-3+i*1.6);p.rotation.x=Math.PI/2;env.add(p)}
  const sd=new T.Mesh(new T.PlaneGeometry(9,3),new T.MeshBasicMaterial({color:0xb8c0cc,side:T.DoubleSide}));sd.position.set(8,1.5,0);sd.rotation.y=Math.PI/2;env.add(sd)
  const pm=new T.PMREMGenerator(r);s.environment=pm.fromScene(env,.02).texture;pm.dispose()
  const key=new T.DirectionalLight(0xffffff,2.4);key.position.set(3,2.5,1.5);s.add(key,new T.HemisphereLight(0xdfe8ff,0x16181c,.7))
  this.cam=new T.PerspectiveCamera(24,1,.1,10);this.cam.position.set(1.62,.22,.46);this.cam.lookAt(0,0,0)
 }
 get(id,cb){if(this.map.has(id))return this.map.get(id);if(!this.waiting.has(id)){this.waiting.add(id);this.queue.push([id,cb])}return null}
 step(n=2){
  for(let i=0;i<n&&this.queue.length;i++){
   const [id,cb]=this.queue.shift();this.init()
   const g=buildWheel({id,diameter:.508,width:.254,detail:1,side:1,brake:false,tyre:{width:.27,sidewall:.33}})
   this.scene.add(g);this.r.render(this.scene,this.cam);this.scene.remove(g)
   const url=this.r.domElement.toDataURL('image/webp',.86);this.map.set(id,url);this.waiting.delete(id);cb?.(id,url)
  }
 }
 dispose(){this.r?.dispose();this.r=null;this.queue.length=0;this.waiting.clear()}
}

export class Workshop{
 constructor(){
  const el=this.el=document.createElement('dialog');el.id='workshop';el.setAttribute('aria-label','Garage')
  el.innerHTML=`
  <div class="ws-stage" id="wsStage"><div class="ws-load" id="wsLoad"><i></i><span>Preparing the garage…</span></div></div>
  <header class="ws-top">
   <div class="ws-brand"><span class="overline">REDLINE NINE · GARAGE</span>
    <div class="ws-car"><button class="ws-ib" data-act="car" data-d="-1" aria-label="Previous car">${svg(ICON.left)}</button>
     <div><small id="wsBadge"></small><h2 id="wsName"></h2></div>
     <button class="ws-ib" data-act="car" data-d="1" aria-label="Next car">${svg(ICON.right)}</button></div></div>
   <div class="ws-tools" role="toolbar" aria-label="View tools">
    <button data-act="compare" id="wsCompare" title="Before / after: show the saved build, then your changes (B)" aria-pressed="false">Before · After</button>
    <button data-act="light" id="wsLight" title="Garage lighting preset (L)">Light · Workshop</button>
    <button data-act="photo" title="Photo mode: hide the interface and capture a picture (P)">Photo mode</button></div>
   <div class="ws-mastery" id="wsMastery"></div>
   <div class="ws-wallet" id="wsWallet"></div>
   <button class="ws-ib ws-x" data-act="close" aria-label="Close garage">${svg(ICON.close)}</button>
  </header>
  <nav class="ws-rail" id="wsRail">${CATS.map(c=>`<button data-rail="${c.id}" title="${c.name}">${svg(ICON[c.id])}<span>${c.short||c.name}</span></button>`).join('')}</nav>
  <section class="ws-panel"><header class="ws-ph"><div><span class="overline" id="wsPO"></span><h3 id="wsPT"></h3></div><p id="wsPS"></p></header><div class="ws-pb" id="wsPB"></div></section>
  <div class="ws-cams" id="wsCams">${SHOTS.map(([s,n])=>`<button data-shot="${s}">${n}</button>`).join('')}<i></i>
   <button data-act="turntable" title="Rotate the turntable">${svg(ICON.spin)}</button><button data-act="orbit" title="Cinematic camera drift">${svg(ICON.orbit)}</button></div>
  <div class="ws-ba" id="wsBA" hidden></div>
  <div class="ws-pbar" id="wsPbar"><span class="overline">PHOTO MODE</span>
   <button class="ws-btn ws-pri" data-act="shoot">Capture PNG</button><button class="ws-btn" data-act="light" data-pl="1">Light · Workshop</button>
   <button class="ws-btn" data-act="turntable">Turntable</button><button class="ws-btn" data-act="orbit">Camera drift</button>
   <button class="ws-btn" data-act="photo">Done</button></div>
  <div class="ws-flash" id="wsFlash"></div>
  <div class="ws-hint">Drag to orbit · Scroll or pinch to zoom · Right-drag to pan</div>
  <footer class="ws-bar">
   <div class="ws-buildname" id="wsBuild"></div>
   <div class="ws-receipt" id="wsReceipt"></div>
   <div class="ws-actions"><button class="ws-btn" data-act="revert" id="wsRevert">Revert</button><button class="ws-btn ws-pri" data-act="buy" id="wsBuy">Purchase &amp; apply</button></div>
  </footer>
  <div class="ws-modal" id="wsModal" hidden></div>
  <div class="ws-lv" id="wsLv" hidden></div>`
  document.body.append(el)
  this.$=id=>el.querySelector('#'+id)
  this.cat='paint';this.axle='both';this.wfam='All';this.wrapFilter='all';this.perfSel=null;this.bench=new Map();this.cache=new Map();this.thumbs=new Thumbs()
  this.turn=false;this.orbit=true;this.tok=0;this.light=0;this.comparing=false
  // B before/after, L lighting preset, P photo mode (not while typing in a field or a modal is up)
  el.addEventListener('keydown',e=>{
   if(e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)||!this.$('wsModal').hidden||!this.$('wsLv').hidden)return
   const k=e.key.toLowerCase()
   if(k==='b'&&!el.classList.contains('ws-photo'))this.compare(!this.comparing)
   else if(k==='l')this.setLight((this.light+1)%LIGHTS.length)
   else if(k==='p')this.photo(!el.classList.contains('ws-photo'))
   else return
   e.preventDefault()
  })
  el.oncancel=e=>{e.preventDefault();if(el.classList.contains('ws-photo'))return this.photo(false);if(!this.$('wsLv').hidden)return this.closeLivery(false);if(!this.$('wsModal').hidden)return this.modal(null);this.tryClose()}
  el.addEventListener('click',e=>this.click(e))
  el.addEventListener('input',e=>this.input(e,false))
  el.addEventListener('change',e=>this.input(e,true))
 }

 // ---------------------------------------------------------------- lifecycle
 async open(id,onClose,host,opts={}){
  this.onClose=onClose
  if(opts.rail&&CATS.some(c=>c.id===opts.rail))this.cat=opts.rail
  if(host&&!this.rev){
   const {RevBay}=await import('./revbay.js?v=1')
   this.rev=new RevBay({...host,onCam:v=>this.revCam(v)}).mount(this.el)
   this.rev.active=()=>this.el.open&&this.$('wsLv').hidden&&this.$('wsModal').hidden
  }
  this.setCar(id,false)
  this.el.showModal();this.renderAll()
  try{await this.init3D();await this.loadCar(id);this.loop()}
  catch(e){console.warn(e);this.$('wsLoad').innerHTML='<span>3D preview needs WebGL 2. Changes still apply and show when you drive.</span>'}
 }
 setCar(id,reload=true){
  this.id=id;this.spec=specs[id];this.key=this.spec.key;this.comparing=false;if(this.$('wsBA'))this.$('wsBA').hidden=true
  this.base=S.getBuild(this.key);this.draft=clone(this.base);this.perfSel=null;this.silhouette=null
  this.rev?.setCar(id)
  if(reload&&this.renderer)this.loadCar(id)
  this.renderAll()
 }
 dirty(){return !same(S.normalize(this.draft,this.key),this.base)}
 tryClose(){
  if(this.dirty())return this.modal({title:'Discard changes?',body:'Your unpurchased changes to this build will be lost.',ok:'Discard',cancel:'Keep editing',run:()=>this.close()})
  this.close()
 }
 // Exhaust camera for the rev bay: frame the tailpipes, then return to the shot the player had.
 revCam(on){
  if(!this.rig)return
  if(on){this.rig.autoOrbit(false);this.rig.goTo('exhaust',1.0)}
  else{this.rig.autoOrbit(this.orbit);this.rig.goTo(this.shotFor(),1.0)}
 }
 close(){
  if(this.rev){if(this.rev.cam)this.rev.setCam(false);this.rev.stop()}
  this.el.classList.remove('ws-photo');this.comparing=false;this.$('wsBA').hidden=true;this.$('wsCompare')?.classList.remove('on')
  cancelAnimationFrame(this.raf);this.raf=0;this.closeLivery(false);this.el.close();this.thumbs.dispose()
  if(this.G?.screen)this.G.screen.userData.auto=true
  this.onClose?.(this.id)
 }
 modal(o){
  const m=this.$('wsModal');if(!o){m.hidden=true;m.innerHTML='';return}
  m.innerHTML=`<div class="ws-mbox"><h3>${ESC(o.title)}</h3><p>${ESC(o.body)}</p><div>${o.cancel?`<button class="ws-btn" data-act="mcancel">${ESC(o.cancel)}</button>`:''}<button class="ws-btn ws-pri" data-act="mok">${ESC(o.ok||'OK')}</button></div></div>`
  m.hidden=false;this._m=o
 }

 // ---------------------------------------------------------------- 3D
 async init3D(){
  if(this.renderer)return
  const stage=this.$('wsStage'),cv=document.createElement('canvas')
  const ctx=cv.getContext('webgl2',{antialias:true,powerPreference:'high-performance'});if(!ctx)throw Error('WebGL 2 is unavailable')
  // Full showroom quality on every device (see world.js); ?lowpower=1 is for automated tests only.
  this.low=/[?&]lowpower=1(&|$)/.test(location.search)
  const r=this.renderer=new T.WebGLRenderer({canvas:cv,context:ctx,antialias:true})
  r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1;r.shadowMap.enabled=!this.low;r.shadowMap.type=T.PCFSoftShadowMap
  stage.prepend(cv)
  this.detail=this.low?0:2
  this.G=buildGarage(r,{quality:this.low?0:innerWidth*innerHeight*devicePixelRatio**2>4.5e6?2:1})
  this.cam=new T.PerspectiveCamera(38,1,.05,90)
  this.rig=new CameraRig(this.cam,cv,this.G);this.rig.autoOrbit(this.orbit);this.setLight(this.light)
  this.figures=new T.Group();this.G.scene.add(this.figures)
  new ResizeObserver(()=>this.resize()).observe(stage);this.resize()
  this.loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 }
 resize(){
  if(!this.renderer)return
  const st=this.$('wsStage'),w=st.clientWidth,h=st.clientHeight;if(!w||!h)return
  this.renderer.setPixelRatio(this.low?.75:Math.min(devicePixelRatio,1.6));this.renderer.setSize(w,h,false)
  this.cam.aspect=w/h
  // The panel covers the left of the stage: shift the projection so the car centres in the open area.
  const panel=this.el.querySelector('.ws-panel'),pw=panel&&w>900?panel.getBoundingClientRect().right-st.getBoundingClientRect().left:0
  if(pw>0)this.cam.setViewOffset(w,h,-pw*.5,0,w,h);else this.cam.clearViewOffset()
  // Narrow screens: the controls sheet covers the lower half. Frame the car, a little smaller, in the
  // strip between the top toolbars and the sheet (photo mode hides the sheet and uses the full view).
  if(w<=900){
   const r=st.getBoundingClientRect(),vis=e=>e&&e.offsetParent&&getComputedStyle(e).display!=='none'
   const sheet=[this.el.querySelector('.ws-rail'),panel].filter(vis).map(e=>e.getBoundingClientRect().top-r.top)
   const top=Math.max(0,...['.ws-tools','.ws-cams'].map(q=>this.el.querySelector(q)).filter(vis).map(e=>e.getBoundingClientRect().bottom-r.top))
   const bottom=sheet.length?Math.min(...sheet):h,open=bottom-top
   if(sheet.length&&open>80){
    const z=Math.max(.42,Math.min(1,open/(h*.6))),cy=top+open*.56
    this.cam.setViewOffset(w*z,h*z,-.5*w*(1-z),.5*h*z-cy,w,h)
   }
  }
  this.cam.updateProjectionMatrix()
 }
 async loadCar(id){
  const tok=++this.tok,ld=this.$('wsLoad');ld.hidden=false;ld.innerHTML='<i></i><span>Rolling the '+ESC(specs[id].label)+' in…</span>'
  let c=this.cache.get(id)
  if(!c){
   const gltf=await this.loader.loadAsync(specs[id].glb+'.glb?v=10')
   const res=new Set();gltf.scene.traverse(o=>{if(o.geometry)res.add(o.geometry);for(const m of [o.material].flat().filter(Boolean)){res.add(m);for(const v of Object.values(m))if(v?.isTexture)res.add(v)}})
   const prev=look.enabled;look.enabled=!this.low
   c={car:playerModel(gltf.scene,id),res};look.enabled=prev
   this.cache.set(id,c)
   // keep at most three cars in memory
   for(const [k,v] of this.cache)if(this.cache.size>3&&k!==id&&v.car!==this.car){this.cache.delete(k);v.res.forEach(x=>x.dispose?.())}
  }
  if(tok!==this.tok||!this.el.open)return
  if(this.car)this.G.turntable.remove(this.car.root)
  this.car=c.car;this.G.turntable.add(this.car.root)
  applyBuild(this.car,this.draft,id,{detail:this.detail})
  const M=carMetrics(this.car);this.G.setCarSize(M.L,M.W,M.H)
  this.dressFigure();this.rig.goTo(this.shotFor(),0);this.rig.goTo('overview',0);this.rig.goTo(this.shotFor(),1.6)
  ld.hidden=true
 }
 shotFor(){return CATS.find(c=>c.id===this.cat)?.shot||'overview'}
 dressFigure(){
  if(!this.figures)return
  this.figures.clear()
  const ch=character(),outfit={top:equipped('top'),cap:equipped('cap'),shades:equipped('shades'),chain:equipped('chain'),watch:watch()}
  const M=this.car&&carMetrics(this.car),W=(M?.W||2)/2,L=M?.L||4.6
  const place=(x,z,r)=>{const f=buildFigure(ch,outfit);f.position.set(x,0,z);f.rotation.y=r;this.figures.add(f)}
  place(-(W+1.25),-L*.18,-Math.PI*.62);if(ch.pair)place(-(W+1.6),L*.05,-Math.PI*.55)
  this.figures.visible=this.cat==='life'
 }
 loop(){
  let last=performance.now(),t=0
  const step=now=>{
   if(!this.el.open)return
   const dt=Math.min(.1,(now-last)/1000);last=now;t+=dt
   const steer=this.cat==='wheels'||this.cat==='brakes'?.65:Math.sin(t*.35)*.12
   // Engine running in the rev bay: the body rocks on its mounts against the crank's torque
   // reaction (sharp blips kick it, the limiter shudders it), idles with a firing-rate tremor,
   // and the exhaust flames come from the same pops the sound engine plays.
   const e=this.rev?.tick(dt),m=this.engineMount||={roll:0,rv:0,last:0}
   let heave=0,flash=0,burst=0
   if(e){
    const p=e.spec,acc=(e.rpm-(m.last||e.rpm))/Math.max(dt,1e-3)/p.limit;m.last=e.rpm
    const kick=clamp(acc*.0042,-.02,.02)+(e.limiter?.0025*Math.sin(t*70):0)
    m.rv+=(kick*90-m.roll*90-m.rv*11)*dt;m.roll+=m.rv*dt
    const fire=e.rpm/60*(p.key==='rs'?3:p.key==='r8'?5:p.key==='svj'?6:p.key==='gtr'?3:4)
    heave=Math.sin(t*fire*.5*Math.PI)*.0007*(1.4-e.rpm/p.limit)
    flash=e.flash;burst=e.burst
   }else{m.roll*=Math.exp(-dt*6);m.rv=0;m.last=0}
   this.car?.update({time:t,speed:0,steer,spin:0,roll:m.roll,pitch:-m.roll*.25,heave,flash,burst,braking:false,lights:true})
   for(const f of this.figures.children)animateFigure(f,t)
   this.G.update(dt,t);this.rig.update(dt)
   this.renderer.render(this.G.scene,this.cam)
   if(this.cat==='wheels'&&!this.low)this.thumbs.step(2)
   this.raf=requestAnimationFrame(step)
  }
  cancelAnimationFrame(this.raf);this.raf=requestAnimationFrame(step)
 }
 // Before / after: the saved build on the car, then back to the changes being previewed.
 compare(on){
  on=!!on&&!!this.car;this.comparing=on
  const b=this.$('wsCompare');b?.classList.toggle('on',on);b?.setAttribute('aria-pressed',on)
  const ba=this.$('wsBA');ba.hidden=!on;if(on)ba.innerHTML='<b>BEFORE</b><span>'+(this.dirty()?'Saved build · your changes are hidden':'No unsaved changes')+'</span>'
  if(this.car)applyBuild(this.car,on?this.base:this.draft,this.id,{detail:this.detail})
 }
 // Lighting presets for the garage: intensity and colour of the rig, exposure and reflections.
 setLight(i){
  this.light=i;const P=LIGHTS[i],G=this.G
  this.el.querySelectorAll('[data-act=light]').forEach(x=>x.textContent='Light · '+P.name)
  if(!G)return
  let n=0
  for(const l of G.lights.children){
   if(!l.isLight)continue
   const u=l.userData.base??={i:l.intensity,c:l.color.clone(),g:l.groundColor?.clone()}
   const key=l.isSpotLight&&!n++,k=l.isHemisphereLight?P.hemi:key?P.key:l.isSpotLight?P.spot:P.hemi
   l.intensity=u.i*k;l.color.copy(u.c)
   if(P.colors&&l.isSpotLight&&!key)l.color.setHex(P.colors[n%P.colors.length])
   else if(P.tint)l.color.lerp(new T.Color(l.isHemisphereLight?P.hemiTint??P.tint:P.tint),.72)
  }
  this.renderer.toneMappingExposure=P.exp;G.scene.environmentIntensity=P.env
 }
 photo(on){
  this.el.classList.toggle('ws-photo',on)
  if(on){this.compare(false);this.rig?.goTo('overview',1.2)}
  requestAnimationFrame(()=>this.resize())
 }
 capture(){
  const r=this.renderer;if(!r)return
  r.render(this.G.scene,this.cam)
  r.domElement.toBlob(b=>{
   if(!b)return toast({tag:'PHOTO',title:'Capture failed'})
   const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='redline-nine-'+specs[this.id].key+'-'+new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')+'.png'
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
   toast({tag:'PHOTO SAVED',title:specs[this.id].label,body:r.domElement.width+' × '+r.domElement.height+' PNG'})
  },'image/png')
  const f=this.$('wsFlash');f.classList.remove('go');void f.offsetWidth;f.classList.add('go')
 }
 preview(){
  if(this.comparing)this.compare(false)
  if(this._pv)return
  this._pv=requestAnimationFrame(()=>{this._pv=0;if(this.car)applyBuild(this.car,this.draft,this.id,{detail:this.detail});this.renderBar()})
 }

 // ---------------------------------------------------------------- events
 click(e){
  const b=e.target.closest("button,[data-rail],[data-shot]");if(!b||!this.el.contains(b))return
  if(b.dataset.rail){this.cat=b.dataset.rail;this.perfSel=null;this.renderAll(true);this.rig?.goTo(this.shotFor(),1.2);if(this.figures)this.figures.visible=this.cat==='life';if(this.cat==='livery')this.openLivery();return}
  if(b.dataset.shot){this.rig?.goTo(b.dataset.shot,1.1);return}
  const a=b.dataset.act;if(!a)return
  const d=this.draft,D=b.dataset
  switch(a){
   case 'close':return this.tryClose()
   case 'mok':{const m=this._m;this.modal(null);m?.run?.();return}
   case 'mcancel':return this.modal(null)
   case 'car':{
    const go=()=>this.setCar((this.id+(+D.d)+specs.length)%specs.length)
    if(this.dirty())return this.modal({title:'Switch car?',body:'Unpurchased changes on this car will be discarded.',ok:'Switch',cancel:'Stay',run:go})
    return go()}
   case 'turntable':this.turn=!this.turn;this.G?.setTurntable(this.turn);this.el.querySelectorAll('[data-act=turntable]').forEach(x=>x.classList.toggle('on',this.turn));return
   case 'orbit':this.orbit=!this.orbit;this.rig?.autoOrbit(this.orbit);this.el.querySelectorAll('[data-act=orbit]').forEach(x=>x.classList.toggle('on',this.orbit));return
   case 'compare':this.compare(!this.comparing);return
   case 'light':this.setLight((this.light+1)%LIGHTS.length);return
   case 'photo':this.photo(!this.el.classList.contains('ws-photo'));return
   case 'shoot':this.capture();return
   case 'revert':this.draft=clone(this.base);this.preview();this.render();return
   case 'buy':return this.buy()
   case 'set':{
    let v=D.v;if(v==='')v=null;else if(v==='true'||v==='false')v=v==='true';else if(D.num!=null)v=+v
    this.setField(D.f,v);break}
   case 'axle':this.axle=D.v;break
   case 'wfam':this.wfam=D.v;break
   case 'wfilter':this.wrapFilter=D.v;break
   case 'finish':{d.finish=D.v;if(D.v==='factory')d.paint=d.paint;break}
   case 'wrap':{const w=WRAPS_BY_ID[D.v];d.wrap=w?{id:w.id,color:d.wrap?.id===w.id?d.wrap.color:undefined,color2:d.wrap?.id===w.id?d.wrap.color2:undefined}:null;break}
   case 'wheel':{const ax=this.axle==='both'?['front','rear']:[this.axle];for(const x of ax){const w=d.wheels[x];w.id=D.v;w.finish=null;w.lipFinish=null}
    if(this.axle!=='both')d.wheels.split=true;break}
   case 'panel':{if(D.v==='body')delete d.panels[D.p];else d.panels[D.p]=D.v==='colour'?(typeof d.panels[D.p]==='string'&&d.panels[D.p][0]==='#'?d.panels[D.p]:d.paint||'#16181b'):D.v;break}
   case 'part':{if(D.v)d.body[D.slot]=D.v;else delete d.body[D.slot];if(D.slot==='aero'&&D.v){const pk=bodyParts(this.key).find(p=>p.id===D.v);for(const id of pk.bundle||[]){const p=bodyParts(this.key).find(x=>x.id===id);if(p)delete d.body[p.slot]}}
    this.rig?.goTo(SLOT_SHOT[D.slot]||'overview',1);break}
   case 'glow':{d.glow.mode=D.v;break}
   case 'zone':{d.glow.zones[D.v]=!d.glow.zones[D.v];break}
   case 'livery':return this.openLivery()
   case 'liveryPreset':{d.livery=presetLivery(D.v);break}
   case 'liveryClear':{d.livery=null;break}
   case 'liveryMastery':{if(!this.own('m-livery'))return toast({tag:'MASTERY',title:'Mastery 5 on the '+this.spec.label,body:'Earn mastery XP by driving this car in traffic runs and events.',rarity:'mythic'});d.livery=masteryLivery(this.spec);break}
   case 'perfSel':{this.perfSel={cat:D.cat,id:D.v};this.render();this.drawDynos();return}
   case 'install':return this.install(D.cat,D.v)
   case 'buildUse':return this.buildOp(()=>useBuild(this.key,+D.i),'Build loaded')
   case 'buildNew':return this.buildOp(()=>newBuild(this.key)||toast({tag:'BUILDS',title:'Six builds per car',body:'Delete one to make room.'}),'New build saved')
   case 'buildDel':return this.modal({title:'Delete build?',body:'Owned parts stay in your inventory.',ok:'Delete',cancel:'Cancel',run:()=>this.buildOp(()=>deleteBuild(this.key,+D.i),'Build deleted')})
   case 'buildRen':{const n=this.el.querySelector(`input[data-bname="${D.i}"]`)?.value?.trim();if(n){renameBuild(this.key,+D.i,n);this.render()}return}
   case 'char':{profile.character=D.v;commit();this.dressFigure();this.render();return}
   case 'buyItem':return this.buyItem(D.kind,D.v)
   default:return
  }
  this.draft=S.normalize(this.draft,this.key);this.preview();this.render()
 }
 setField(f,v){
  const d=this.draft
  if(f.startsWith('wheels.')&&this.axle==='both'&&/^wheels\.front\./.test(f)){
   const k=f.split('.')[2],fit=S.FITMENT[this.key]
   if(k==='diameter'||k==='width'){const i=k==='diameter'?0:1,delta=v-fit.front[i];setPath(d,'wheels.front.'+k,v);setPath(d,'wheels.rear.'+k,fit.rear[i]+delta);return}
   setPath(d,f,v);setPath(d,f.replace('.front.','.rear.'),v);return
  }
  if(f==='twoToneOn'){d.twoTone=v?d.twoTone||'#16181b':null;return}
  setPath(d,f,v)
  if(f==='wheels.split'&&!v)this.axle='both'
 }
 input(e,final){
  const i=e.target;if(!i.dataset?.f||!this.el.contains(i))return
  if(i.closest('.ws-lv'))return
  let v=i.type==='checkbox'?i.checked:i.type==='range'?+i.value:i.value
  if(i.type==='color')v=v.toLowerCase()
  if(i.dataset.f==='plate.text')v=v.toUpperCase().replace(/[^A-Z0-9 \-]/g,'').slice(0,8)
  this.setField(i.dataset.f,v)
  if(i.type==='range'){const o=this.el.querySelector(`output[data-out="${i.dataset.f}"]`);if(o)o.textContent=(this.fmts[i.dataset.f]||String)(v);i.style.setProperty('--p',((v-i.min)/(i.max-i.min||1)*100).toFixed(1)+'%')}
  if(i.type==='color'){const l=i.closest('.pick');l?.style.setProperty('--c',v)}
  if(!final){this.preview();if(i.dataset.f.startsWith('stance.'))this.liveStance();return}
  this.draft=S.normalize(this.draft,this.key);this.preview();this.render()
 }

 // ---------------------------------------------------------------- purchase
 extras(){
  const owned=new Set(Object.keys(profile.inv).filter(k=>k.startsWith('decal:')).map(k=>k.slice(6)))
  const strip=l=>l&&{...l,layers:l.layers.filter(x=>!String(x.id).startsWith('MS-'))}
  const c=liveryCost(strip(this.base.livery),strip(this.draft.livery),owned)
  const decals=[...new Set((this.draft.livery?.layers||[]).map(l=>l.decal).filter(Boolean))].map(id=>'decal:'+id)
  return c||decals.some(d=>!profile.inv[d])?[{label:'Livery vinyl',price:c,grants:decals,perCar:false}]:[]
 }
 receipt(){
  const n=S.normalize(this.draft,this.key)
  const lines=[...S.quote(this.key,this.base,n),...this.extras().filter(l=>l.price>0)]
  return {lines,cost:S.total(lines),locks:S.buildLocks(this.key,n,ML),dirty:!same(n,this.base)}
 }
 buy(){
  const R=this.receipt();if(!R.dirty)return
  if(R.locks.length)return toast({tag:'LOCKED',title:R.locks[0],body:'Remove it from the build or unlock it first.',rarity:'mythic'})
  if(R.cost>profile.rt)return toast({tag:'NOT ENOUGH RT',title:fmt(R.cost-profile.rt)+' RT short',body:'Earn Redline Tokens in traffic runs, events and challenges.'})
  const res=S.commitBuild(this.key,this.draft,ML,this.extras())
  if(!res.ok)return toast({tag:'GARAGE',title:res.reason})
  this.base=S.getBuild(this.key);this.draft=clone(this.base);saveBuild(this.key);checkAchievements();commit()
  const top=res.lines.map(l=>({l,r:l.own?.startsWith('wrap:')?WRAPS_BY_ID[l.own.slice(5)].rarity:rarityOf(l.price)})).sort((a,b)=>RARITY_BY[b.r].rank-RARITY_BY[a.r].rank)[0]
  if(top&&RARITY_BY[top.r].rank>=2)celebrateUnlock({title:top.l.label,sub:res.spent?'−'+fmt(res.spent)+' RT':'Reinstalled',rarity:top.r,note:'Fitted to your '+this.spec.label})
  else toast({tag:'GARAGE',title:'Build applied',body:res.spent?fmt(res.spent)+' RT spent':'No charge: everything was already owned.',rarity:'uncommon'})
  this.preview();this.renderAll()
 }
 install(cat,id){
  const r=S.installPart(this.key,this.spec,cat,id)
  if(!r.ok)return toast({tag:'PERFORMANCE',title:r.reason})
  saveBuild(this.key);checkAchievements();commit()
  const o=PERF[cat].options.find(x=>x.id===id)
  if(r.bought&&RARITY_BY[r.rarity].rank>=2)celebrateUnlock({title:o.name,sub:'−'+fmt(r.price)+' RT',rarity:r.rarity,note:'Installed on your '+this.spec.label})
  else toast({tag:'PERFORMANCE',title:o.name+(o.price?' installed':' refitted'),body:r.bought?fmt(r.price)+' RT':'',rarity:'uncommon'})
  // stance limits depend on the suspension
  this.base=S.getBuild(this.key);this.draft=S.normalize(this.draft,this.key);this.perfSel=null;this.preview();this.renderAll()
 }
 buildOp(fn,msg){
  const go=()=>{fn();this.base=S.getBuild(this.key);this.draft=clone(this.base);this.preview();this.renderAll();toast({tag:'BUILDS',title:msg})}
  if(this.dirty())return this.modal({title:'Unsaved changes',body:'Purchase or revert your current changes first, or discard them now.',ok:'Discard and continue',cancel:'Cancel',run:()=>{this.draft=clone(this.base);go()}})
  go()
 }
 buyItem(kind,id){
  const list=kind==='watch'?WATCHES:WEAR,item=list.find(x=>x.id===id),own=profile.owned[kind]
  if(!own.includes(id)){if(!spend(item.price))return toast({tag:'NOT ENOUGH RT',title:item.name,body:fmt(item.price)+' RT'});own.push(id)}
  profile.equip[kind==='watch'?'watch':item.slot]=id;commit();this.dressFigure();this.renderAll()
 }

 // ---------------------------------------------------------------- livery studio overlay
 openLivery(){
  if(!this.car)return
  const ov=this.$('wsLv');ov.hidden=false;ov.innerHTML=''
  const M=carMetrics(this.car),st=buildState(this.car)
  try{this.silhouette??=silhouetteFromObject(this.car.body,{paint:st?.paint||null})}catch(e){console.warn(e);this.silhouette=null}
  const owned=new Set(Object.keys(profile.inv).filter(k=>k.startsWith('decal:')).map(k=>k.slice(6)))
  this.lvBefore=clone(this.draft.livery)
  this.lv=mountLiveryEditor(ov,{livery:this.draft.livery||newLivery(),size:[M.L,M.W,M.H],silhouette:this.silhouette,owned,savedDesigns:profile.liveries,
   onSaveDesign:()=>commit(),onDeleteDesign:()=>commit(),
   onPreview:l=>{this.draft.livery=l.layers.length?l:null;this.preview()},
   onApply:l=>{this.draft.livery=l.layers.length?l:null;this.closeLivery(true)}})
  const back=document.createElement('button');back.className='ws-lvback ws-btn';back.textContent='Cancel';back.onclick=()=>this.closeLivery(false);ov.append(back)
 }
 closeLivery(keep){
  const ov=this.$('wsLv');if(ov.hidden)return
  if(!keep)this.draft.livery=this.lvBefore??null
  this.lv?.destroy();this.lv=null;ov.hidden=true;ov.innerHTML=''
  if(this.cat==='livery')this.render()
  this.preview()
 }

 // ---------------------------------------------------------------- rendering
 renderAll(top=false){this.renderHead();this.render(top);this.renderBar()}
 renderHead(){
  const s=this.spec;if(!s)return
  this.$('wsBadge').textContent=s.badge+' · '+s.tag;this.$('wsName').textContent=s.label
  const L=levelProgress()
  this.$('wsWallet').innerHTML=`<div class="ws-lvring" style="--p:${(L.frac*100).toFixed(1)}%"><b>${L.level}</b></div><div><small>${profile.prestige?'PRESTIGE '+profile.prestige+' · ':''}LEVEL ${L.level}</small><strong>${fmt(profile.rt)} <em>RT</em></strong></div>`
  const m=masteryProgress?.(this.key),ml=ML(this.key)
  const medal=ml>=10?'gold':ml>=7?'silver':ml>=3?'bronze':''
  this.$('wsMastery').innerHTML=`<small>${ESC(s.short||s.label).toUpperCase()} MASTERY</small><strong>${medal?`<b class="ws-medal ${medal}" title="${medal} mastery badge"></b>`:''}${ml}<em>/10</em></strong><i style="--p:${((m?.frac??0)*100).toFixed(1)}%"></i>`
  this.el.querySelectorAll("#wsRail button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.rail===this.cat))
  this.el.querySelector('[data-act="turntable"]')?.classList.toggle('on',this.turn)
  this.el.querySelector('[data-act="orbit"]')?.classList.toggle('on',this.orbit)
  const bl=builds(this.key);this.$('wsBuild').innerHTML=`<small>ACTIVE BUILD</small><b>${ESC(bl.list[bl.active]?.name||'Build 1')}</b>`
 }
 renderBar(){
  const R=this.receipt(),buy=this.$('wsBuy'),rc=this.$('wsReceipt')
  this.$('wsRevert').disabled=!R.dirty
  buy.disabled=!R.dirty||R.locks.length>0||R.cost>profile.rt
  buy.innerHTML=!R.dirty?'No changes':R.locks.length?svg(ICON.lock)+'Locked':R.cost>profile.rt?'Not enough RT':R.cost?`Purchase &amp; apply <b>${fmt(R.cost)} RT</b>`:'Apply <b>free</b>'
  if(!R.dirty){rc.innerHTML='<span class="ws-rnone">Everything shown is fitted to your car.</span>';return}
  const rows=R.lines.map(l=>`<li><span>${ESC(l.label)}</span><b>${fmt(l.price)} RT</b></li>`).join('')
  const lk=R.locks.map(l=>`<li class="lk">${svg(ICON.lock)}<span>${ESC(l)}</span></li>`).join('')
  rc.innerHTML=`<div class="ws-rhead"><span>${R.lines.length?R.lines.length+' item'+(R.lines.length>1?'s':''):'Free changes'}</span><b>${fmt(R.cost)} RT</b><small>${R.cost>profile.rt?'You have '+fmt(profile.rt)+' RT':'Balance after: '+fmt(profile.rt-R.cost)+' RT'}</small></div><ul>${lk}${rows||'<li><span>Recolours of owned items and adjustments</span><b>free</b></li>'}</ul>`
  rc.classList.toggle('warn',R.locks.length>0||R.cost>profile.rt)
 }
 render(top=false){
  const c=CATS.find(x=>x.id===this.cat),pb=this.$('wsPB'),y=top?0:pb.scrollTop
  this.$('wsPO').textContent=String(CATS.indexOf(c)+1).padStart(2,'0')+' / '+String(CATS.length).padStart(2,'0')
  this.$('wsPT').textContent=c.name;this.$('wsPS').textContent=c.sub
  this.fmts={}
  pb.innerHTML=this['p_'+this.cat]()
  pb.scrollTop=y
  if(this.cat==='perf'||this.cat==='brakes'||this.cat==='stance')this.drawDynos()
  if(this.cat==='life')pb.querySelectorAll('canvas[data-watch]').forEach(cv=>drawWatch(cv.getContext('2d'),WATCHES.find(x=>x.id===cv.dataset.watch),80,80,44))
  this.renderHead()
 }
 own(id,perCar=true){return owns(id,perCar?this.key:undefined)}

 // ---------- Paint ----------
 p_paint(){
  const d=this.draft,b=this.base,fc=d.paint||'#8a8f99'
  const sig=S.SIGNATURE[this.key],sigOwn=this.own('m-paint')
  let h=sec('Body colour',swatches('paint',d.paint,PAINT,{none:true})+(sig?`<button class="ws-excl${d.paint===sig[1]?' on':''}${sigOwn?'':' locked'}" data-act="set" data-f="paint" data-v="${sig[1]}"><i style="--c:${sig[1]}"></i><span><b>${ESC(sig[0])}</b><small>${ESC(this.spec.short||this.spec.label)} signature colour</small></span><em>${sigOwn?'Unlocked':svg(ICON.lock)+MASTERY_LABEL('m-paint')}</em></button>`:''),
   {note:`Respray ${SERVICE.colour} RT per colour change. Factory: ${ESC(this.spec.paintName||'original paint')}.`})
  h+=sec('Finish','<div class="ws-grid g3">'+[{id:'factory',name:'Factory',price:0},...FINISH_LIST].map(f=>card({act:'finish',data:{v:f.id},on:d.finish===f.id,name:f.name,price:f.price,own:f.price>0&&this.own('fin:'+f.id),free:'Free',
   style:`--c:${fc};--c2:${d.color2};background:${FINISH_CSS[f.id]||FINISH_CSS.gloss}`})).join('')+'</div>'+
   (d.finish==='shift'?`<div class="ws-sub"><span>Flip colour</span>${swatches('color2',d.color2,PAINT)}</div>`:''),{note:'A finish is bought once per car; changing colours later is a respray.'})
  h+=sec('Panels',`<div class="ws-panels">${PANELS.map(p=>{const v=d.panels[p.id]||'body',k=v[0]==='#'?'colour':v
   return `<div class="ws-prow"><span>${p.name}</span><div class="ws-seg">${[['body','Body'],['colour','Colour'],['carbon','Carbon'],['black','Black']].map(([x,n])=>`<button data-act="panel" data-p="${p.id}" data-v="${x}" aria-pressed="${k===x}">${n}</button>`).join('')}</div>${k==='colour'?`<label class="ws-sw pick mini" style="--c:${v}"><input type="color" data-f="panels.${p.id}" value="${v}"></label>`:''}</div>`}).join('')}</div>`,
   {note:`${SERVICE.panel} RT per painted panel, ${SERVICE.panel*6} RT in carbon. Carbon hood and roof parts in Body kit also save weight.`})
  h+=sec('Two-tone',`${toggle('twoToneOn','Lower body in a second colour',!!d.twoTone,{price:fmt(SERVICE.twoTone)+' RT'})}${d.twoTone?swatches('twoTone',d.twoTone,PAINT):''}`)
  h+=sec('Trim & glass',toggle('chromeDelete','Chrome delete (satin black trim)',d.chromeDelete,{price:this.own('chromedelete')?'Owned':fmt(SERVICE.chromeDelete)+' RT'})+
   slider('tint','Window tint',d.tint,0,1,.01,this.f('tint',v=>v<.05?'Clear':Math.round(v*100)+'%')),{note:`Tint ${SERVICE.tint} RT once per car.`})
  return h
 }
 f(k,fn){this.fmts[k]=fn;return fn}

 // ---------- Wraps ----------
 p_wrap(){
  const d=this.draft,cur=d.wrap?.id,flt=this.wrapFilter
  const list=WRAP_LIST.filter(w=>flt==='all'||(flt==='owned'?this.own('wrap:'+w.id,false):flt==='animated'?w.animated:w.rarity===flt))
  let h=`<div class="ws-chips wrapf">${[['all','All'],['owned','Owned'],['animated','Animated'],...['common','uncommon','rare','epic','legendary','mythic','prestige'].map(r=>[r,RARITY_BY[r].name])].map(([v,n])=>`<button data-act="wfilter" data-v="${v}" aria-pressed="${flt===v}" class="r-${v}">${n}</button>`).join('')}</div>`
  if(cur){const w=WRAPS_BY_ID[cur],lk=S.wrapLock(w,this.key,ML)
   h+=sec(ESC(w.name),`<p class="ws-desc">${ESC(w.desc||'')}</p>${lk?`<p class="ws-lock">${svg(ICON.lock)}Unlock: ${ESC(w.req?.desc||lk)}</p>`:''}`+
    (w.colorable?`<div class="ws-sub"><span>Colour</span>${swatches('wrap.color',d.wrap.color||w.color,PAINT)}</div>`+(w.color2?`<div class="ws-sub"><span>Second colour</span>${swatches('wrap.color2',d.wrap.color2||w.color2,PAINT)}</div>`:''):'')+
    (S.TINTABLE_CHROME.includes(w.id)?`<div class="ws-sub"><span>Chrome tint · ${this.own('m-wrap')?'unlocked':MASTERY_LABEL('m-wrap')+' on this car'}</span>${swatches('wrap.color',d.wrap.color||null,['#ff3b4f','#ff9a1f','#ffd21f','#3dff8a','#22d3ff','#3b6bff','#b04dff','#ff4fd8'],{none:true,noneLabel:'Pure'})}</div>`:'')+
    `<button class="ws-btn ghost" data-act="wrap" data-v="">Remove wrap</button>`,{cls:'r-'+w.rarity+' ws-feature',right:`<i class="ws-rar r-${w.rarity}">${RARITY_BY[w.rarity].name}${w.animated?' · Animated':''}</i>`})}
  h+='<div class="ws-grid g3 wraps">'+list.map(w=>card({act:'wrap',data:{v:w.id},on:cur===w.id,name:w.name,sub:w.animated?'Animated':'',price:w.price,rarity:w.rarity,own:this.own('wrap:'+w.id,false),lock:S.wrapLock(w,this.key,ML),
   style:`background:${wrapPreviewCSS(w.id,cur===w.id?{color:d.wrap.color,color2:d.wrap.color2}:{})}`,badge:w.animated?'<i class="ws-anim">LIVE</i>':''})).join('')+'</div>'
  h+='<p class="ws-note">Wraps are owned once and fit every car. Try any wrap on the car; locked wraps show what unlocks them.</p>'
  return h
 }

 // ---------- Livery ----------
 p_livery(){
  const L=this.draft.livery,n=L?.layers?.length||0
  let h=sec('Livery studio',`<p class="ws-desc">${n?n+' layer'+(n>1?'s':'')+' on this car.':'No vinyl on this car yet.'} Place decals, numbers, stripes and lettering on the left, right and top views; changes show on the car live.</p><button class="ws-btn ws-pri wide" data-act="livery">${svg(ICON.livery)}Open livery studio</button>${n?'<button class="ws-btn ghost" data-act="liveryClear">Remove all vinyl</button>':''}`)
  const mo=this.own('m-livery')
  h+=sec('Mastery livery','<div class="ws-grid g2">'+card({act:'liveryMastery',name:(this.spec.short||this.spec.label)+' Master',sub:'Gold stripes and your car\'s name',rarity:'mythic',own:mo,lock:mo?null:MASTERY_LABEL('m-livery')})+'</div>',{note:'Car-exclusive. Free to apply once earned through mastery.'})
  h+=sec('Quick start','<div class="ws-grid g2">'+LIVERY_PRESETS.map(p=>card({act:'liveryPreset',data:{v:p.id},name:p.name,sub:p.desc||'',price:liveryCost(null,p.livery,new Set()),free:'Free'})).join('')+'</div>',{note:'New text 150 RT, numbers 120 RT, decals their own price. Moving, resizing and recolouring layers is free.'})
  return h
 }

 // ---------- Wheels ----------
 p_wheels(){
  const d=this.draft,W=d.wheels,ax=this.axle==='both'?'front':this.axle,w=W[ax],fit=S.FITMENT[this.key],r=S.wheelRange(this.key,ax),fac=w.id==='factory'
  let h=`<div class="ws-seg wide">${[['both','Front & rear'],['front','Front'],['rear','Rear']].map(([v,n])=>`<button data-act="axle" data-v="${v}" aria-pressed="${this.axle===v}">${n}</button>`).join('')}</div>`
  if(this.axle!=='both'&&!W.split)h+=`<p class="ws-note">Editing one axle splits front and rear designs. <button class="ws-link" data-act="set" data-f="wheels.split" data-v="true">Split now</button></p>`
  else if(W.split)h+=`<p class="ws-note">Front and rear are independent. <button class="ws-link" data-act="set" data-f="wheels.split" data-v="false">Match rear to front</button></p>`
  const fams=['All','Factory',...WHEEL_FAMILIES]
  h+=`<div class="ws-chips">${fams.map(f=>`<button data-act="wfam" data-v="${f}" aria-pressed="${this.wfam===f}">${f}</button>`).join('')}</div>`
  const list=WHEELS.filter(x=>this.wfam==='All'||this.wfam===x.family)
  const thumb=id=>{const u=this.low?null:this.thumbs.get(id,(i,url)=>{const el=this.el.querySelector(`.ws-card[data-v="${i}"] .ws-thumb`);if(el)el.innerHTML=`<img src="${url}" alt="">`});return u?`<img src="${u}" alt="">`:`<span class="ws-wph">${svg(ICON.wheels)}</span>`}
  h+='<div class="ws-grid g3 wheels">'+(this.wfam==='All'||this.wfam==='Factory'?card({act:'wheel',data:{v:'factory'},on:fac,name:'Factory wheels',sub:fit[ax].join('″ × ')+'″',free:'Free',thumb:`<span class="ws-wph">${svg(ICON.wheels)}</span>`}):'')+
   (this.wfam==='Factory'?'':list.map(x=>card({act:'wheel',data:{v:x.id},on:w.id===x.id,name:x.name,sub:x.family,price:x.price,own:this.own('wheel:'+x.id),lock:S.wheelLock(x),thumb:thumb(x.id)})).join(''))+'</div>'
  const info=fac?null:WHEELS.find(x=>x.id===w.id)
  if(info)h+=sec(ESC(info.name),`<p class="ws-desc">${ESC(info.desc||'')}</p>`,{cls:'ws-feature r-'+rarityOf(info.price),right:`<i class="ws-rar r-${rarityOf(info.price)}">${info.family}</i>`})
  const off=fac?{disabled:true,hint:'Choose an aftermarket wheel to change size.'}:{}
  h+=sec('Size & fitment',
   slider(`wheels.${ax}.diameter`,'Rim diameter',w.diameter,r.diameter[0],r.diameter[1],1,this.f(`wheels.${ax}.diameter`,v=>v+'″'),off)+
   slider(`wheels.${ax}.width`,'Rim width',w.width,r.width[0],r.width[1],.5,this.f(`wheels.${ax}.width`,v=>(+v).toFixed(1)+'″'),off)+
   slider(`wheels.${ax}.offset`,'Offset (poke)',w.offset,r.offset[0],r.offset[1],1,this.f(`wheels.${ax}.offset`,v=>(v>0?'+':'')+v+' mm'))+
   slider(`wheels.${ax}.profile`,'Tyre sidewall',w.profile,-1,1,.05,this.f(`wheels.${ax}.profile`,v=>v<-.3?'Stretched':v>.3?'Meaty':'Square'),off),
   {note:`Factory: ${fit.front.join('″×')}″ front, ${fit.rear.join('″×')}″ rear. Bigger rims keep the rolling diameter: the sidewall gets thinner. Offset is limited by fender cover so wheels never clip.`})
  const finList=Object.entries(WHEEL_FINISHES)
  const curF=w.finish||(info?.defaultFinish)||null
  h+=sec('Finish',`<div class="ws-fin">${(fac?[['','Factory']]:[]).concat(finList.map(([k,f])=>[k,f.name])).map(([k,n])=>{const f=WHEEL_FINISHES[k],c=f?(f.useColor?w.color:'#'+new T.Color(f.color??0x222222).getHexString()):'#555'
   const lk=f?.mastery&&!this.own('m-wheel')
   return `<button data-act="set" data-f="wheels.${ax}.finish" data-v="${k}" aria-pressed="${(curF||'')===k}" title="${ESC(n)}${lk?' · '+MASTERY_LABEL('m-wheel'):''}" class="${f?.mastery?'excl':''}${lk?' lk':''}"><i style="--c:${c}" class="${f?.carbon?'cf':''}${f?.metalness>.6?' mt':''}"></i>${ESC(n)}${lk?svg(ICON.lock):''}</button>`}).join('')}</div>`+
   (/^custom/.test(curF||'')?`<div class="ws-sub"><span>Wheel colour</span>${swatches(`wheels.${ax}.color`,w.color,[...CALIPER_COL,'#c9cdd3','#50565f'])}</div>`:''),
   {note:fac?'Refinishing factory wheels: '+SERVICE.wheelColour+' RT.':'Colour changes on owned wheels are a '+SERVICE.wheelColour+' RT refinish.'})
  if(info&&WHEEL_LIP_FAMILIES.has(info.family))h+=sec('Lip / barrel',`<div class="ws-fin">${finList.filter(([k])=>!/^custom-/.test(k)).map(([k,f])=>`<button data-act="set" data-f="wheels.${ax}.lipFinish" data-v="${k}" aria-pressed="${(w.lipFinish||info.defaultLip)===k}"><i style="--c:${f.useColor?w.lipColor:'#'+new T.Color(f.color??0x222222).getHexString()}"></i>${ESC(f.name)}</button>`).join('')}</div>`+
   ((w.lipFinish||'')==='custom'?`<div class="ws-sub"><span>Lip colour</span>${swatches(`wheels.${ax}.lipColor`,w.lipColor,CALIPER_COL)}</div>`:''))
  h+=sec('Tyres',`${chips('wheels.lettering',W.lettering,S.TYRE_BRANDS.map(b=>[b,b||'Plain']))}${W.lettering?`<div class="ws-sub"><span>Letter colour</span>${swatches('wheels.letterColor',W.letterColor,['#f2f2f0','#ffd400','#ff2d55','#00b7ff','#7dff3a','#b07dff'])}</div>`:''}`,
   {note:fac?'Raised tyre lettering needs aftermarket wheels.':'Raised sidewall lettering '+SERVICE.tyreLettering+' RT once per car.'})
  return h
 }

 // ---------- Brakes ----------
 p_brakes(){
  const d=this.draft,B=d.brakes,inst=parts(this.key)
  let h=this.perfBlock('brakes','Brake system','Real stopping power: pads, big brake kit or carbon-ceramics. Measured 100–0 km/h with the game physics.')
  h+=sec('Calipers','<div class="ws-grid g3">'+[['factory','Factory'],...BRAKE_CALIPERS.map(c=>[c,S.caliperName(c)])].map(([c,n])=>card({act:'set',data:{f:'brakes.caliper',v:c},on:B.caliper===c,name:n,price:c==='factory'?0:S.CALIPER_PRICE[c],own:c!=='factory'&&this.own('cal:'+c),free:'Free'})).join('')+'</div>',{note:'Caliper bodies are visual; braking force comes from the brake system above.'})
  const gl=this.own('m-caliper')
  h+=sec('Caliper colour',swatches('brakes.color',B.color,CALIPER_COL,{none:true})+`<button class="ws-excl gold${B.color===S.GOLD_LEAF?' on':''}${gl?'':' locked'}" data-act="set" data-f="brakes.color" data-v="${S.GOLD_LEAF}"><i style="--c:${S.GOLD_LEAF}"></i><span><b>Gold leaf</b><small>Mastery calipers for the ${ESC(this.spec.short||this.spec.label)}</small></span><em>${gl?'Unlocked':svg(ICON.lock)+MASTERY_LABEL('m-caliper')}</em></button>`,{note:SERVICE.caliper+' RT per colour change.'})
  h+=sec('Rotors','<div class="ws-grid g3">'+BRAKE_ROTORS.map(r=>{const ccb=r==='carbon-ceramic',lock=ccb&&inst.brakes!=='ccb'?'Fit carbon-ceramic brakes':null
   return card({act:'set',data:{f:'brakes.rotor',v:r},on:B.rotor===r,name:S.rotorName(r),price:S.ROTOR_PRICE[r]||0,own:r!=='plain'&&!ccb&&this.own('rot:'+r),lock,free:ccb?'With CCB kit':'Free'})}).join('')+'</div>')
  return h
 }

 // ---------- Stance ----------
 p_stance(){
  const d=this.draft,St=d.stance,L=S.limits(this.key,d),susp=parts(this.key).suspension||'stock',plus=S.STANCE_PLUS.includes(this.key)
  let h=plus?`<p class="ws-badge">${svg(ICON.bolt)}Extended stance range on the ${ESC(this.spec.label)}</p>`:''
  h+=this.perfBlock('suspension','Suspension','Ranges grow with the hardware: springs, coilovers, air or race geometry.')
  const mm=v=>(v>0?'+':'')+Math.round(v)+' mm',deg=v=>(v>0?'+':'')+(+v).toFixed(1)+'°'
  h+=sec('Ride height',slider('stance.rideF','Front',St.rideF,L.rideF[0],L.rideF[1],1,this.f('stance.rideF',mm))+slider('stance.rideR','Rear',St.rideR,L.rideR[0],L.rideR[1],1,this.f('stance.rideR',mm))+
   (L.air?toggle('stance.aired','Air out when parked',St.aired):''),{note:L.air?'Air suspension drops to the floor when parked and rises before you drive.':'Fit air suspension to air out when parked.'})
  h+=sec('Alignment',slider('stance.camberF','Front camber',St.camberF,L.camberF[0],L.camberF[1],.1,this.f('stance.camberF',deg))+slider('stance.camberR','Rear camber',St.camberR,L.camberR[0],L.camberR[1],.1,this.f('stance.camberR',deg))+
   slider('stance.trackF','Front track (per side)',St.trackF,L.trackF[0],L.trackF[1],1,this.f('stance.trackF',mm))+slider('stance.trackR','Rear track (per side)',St.trackR,L.trackR[0],L.trackR[1],1,this.f('stance.trackR',mm)),
   {note:'Up to about −2.5° of camber improves cornering; more looks aggressive but costs grip under braking. Track is limited by fender cover; flares and widebody kits allow more.'})
  h+=sec('Spring rate',slider('stance.stiff','Stiffness',St.stiff,L.stiff[0],L.stiff[1],.05,this.f('stance.stiff',v=>'×'+(+v).toFixed(2)),susp==='stock'?{disabled:true,hint:'Adjustable with aftermarket suspension.'}:{}))
  const kitLock=S.lockReason({gate:'stance'})
  h+=sec('Advanced stance kit',toggle('stance.kit','Extreme camber and track ranges',St.kit,{price:this.own('stancekit')?'Owned':'6,000 RT',disabled:!!kitLock&&!this.own('stancekit')})+(kitLock&&!this.own('stancekit')?`<p class="ws-lock">${svg(ICON.lock)}${kitLock}</p>`:''))
  h+=`<div class="ws-live" id="wsLiveStance">${this.stanceMeters()}</div>`
  return h
 }
 stanceMeters(){
  const a=this.measure(this.base.stance,this.base.body),b=this.measure(this.draft.stance,this.draft.body)
  const row=(n,x,y,u,better)=>{const dlt=y-x,good=better==='low'?dlt<0:dlt>0;return `<div><span>${n}</span><b>${y.toFixed(u==='m'?1:2)}${u}</b>${Math.abs(dlt)>.004?`<em class="${good?'up':'down'}">${dlt>0?'+':''}${dlt.toFixed(u==='m'?1:2)}</em>`:''}</div>`}
  return '<h4>Handling now</h4>'+row('Lateral grip',a.corner,b.corner,' g·10','high')+row('Braking 100–0',a.brake,b.brake,'m','low')
 }
 liveStance(){clearTimeout(this._ls);this._ls=setTimeout(()=>{const el=this.$('wsLiveStance');if(el)el.innerHTML=this.stanceMeters()},120)}
 measure(stance,body,inst){
  const key=JSON.stringify([this.key,inst||parts(this.key),stance,body])
  let m=this.bench.get(key)
  if(!m){const p=tuned(this.spec,inst||parts(this.key),body,stance),b=benchmark(p);m={...b,p};this.bench.set(key,m)}
  return m
 }

 // ---------- Body ----------
 p_body(){
  const d=this.draft,kit=bodyParts(this.key)
  let h=''
  for(const slot of BODY_SLOTS){
   if(slot==='plate')continue
   const list=kit.filter(p=>p.slot===slot);if(!list.length)continue
   const cur=d.body[slot]||null,inAero=d.body.aero&&kit.find(p=>p.id===d.body.aero)?.bundle?.some(id=>list.some(p=>p.id===id))
   h+=sec(SLOT_NAME[slot],'<div class="ws-grid g2">'+card({act:'part',data:{slot,v:''},on:!cur&&!inAero,name:inAero?'In aero package':'Stock',free:'Free'})+
    list.map(p=>card({act:'part',data:{slot,v:p.id},on:cur===p.id,name:p.name,sub:p.bundle?'Includes '+p.bundle.length+' parts':p.wide?'+'+Math.round(p.wide*1000)+' mm per side':'',price:p.price,own:this.own(p.id),lock:this.own(p.id)?null:S.lockReason(p)})).join('')+'</div>')
  }
  h+='<p class="ws-note">Every part is made for this car and placed on its measured body lines. Wings, splitters and diffusers add real downforce (and a little drag); carbon hoods and roofs save weight.</p>'
  return h
 }

 // ---------- Lighting ----------
 p_lights(){
  const d=this.draft,G=d.glow
  let h=sec('Underglow','<div class="ws-grid g4">'+GLOW_MODES.map(m=>m.mastery?card({act:'glow',data:{v:m.id},on:G.mode===m.id,name:m.name,rarity:'mythic',own:this.own(m.mastery),lock:this.own(m.mastery)?null:MASTERY_LABEL(m.mastery)})
   :card({act:'glow',data:{v:m.id},on:G.mode===m.id,name:m.name,price:m.price,own:m.price&&this.own(m.anim?'glow:anim':'glow:solid'),free:'Free'})).join('')+'</div>'+
   (G.mode!=='off'?`<div class="ws-sub"><span>Colour</span>${swatches('glow.color',G.color,NEON)}</div>`+(['gradient','strobe','signature'].includes(G.mode)?`<div class="ws-sub"><span>Second colour</span>${swatches('glow.color2',G.color2,NEON)}</div>`:'')+
    (G.mode!=='solid'?slider('glow.speed','Animation speed',G.speed,.25,3,.05,this.f('glow.speed',v=>'×'+(+v).toFixed(2))):'')+
    `<div class="ws-sub"><span>Zones</span><div class="ws-seg">${['front','left','right','rear'].map(z=>`<button data-act="zone" data-v="${z}" aria-pressed="${!!G.zones[z]}">${z[0].toUpperCase()+z.slice(1)}</button>`).join('')}</div></div>`:''),
   {note:`Solid ${fmt(SERVICE.glow)} RT, animated modes ${fmt(SERVICE.glowAnim)} RT (owned once per car). The strips light the ground under the car.`})
  h+=sec('Interior ambient',swatches('interior',d.interior,NEON,{none:true,noneLabel:'Off'}),{note:SERVICE.interior+' RT once per car.'})
  h+=sec('Headlight accent',swatches('accent',d.accent,NEON,{none:true,noneLabel:'Off'}),{note:SERVICE.accent+' RT once per car.'})
  h+=sec('Light tint',slider('headTint','Headlights',d.headTint,0,1,.01,this.f('headTint',v=>v<.03?'None':Math.round(v*100)+'%'))+slider('tailTint','Tail lights',d.tailTint,0,1,.01,this.f('tailTint',v=>v<.03?'None':Math.round(v*100)+'%')),{note:SERVICE.lightTint+' RT once per car.'})
  h+=sec('Licence plate',chips('plate.style',d.plate.style,[['euro','Euro'],['us','US'],['jdm','JDM'],['none','Delete']])+(d.plate.style!=='none'?toggle('plate.frame','Gold mastery plate frame',d.plate.frame,{price:this.own('m-plate')?'Unlocked':MASTERY_LABEL('m-plate')})+`<label class="ws-txt"><span>Plate text</span><input type="text" data-f="plate.text" maxlength="8" value="${ESC(d.plate.text)}" placeholder="REDLINE9" spellcheck="false"></label>`:''),{note:SERVICE.plate+' RT per change.'})
  return h
 }

 // ---------- Performance ----------
 perfBlock(cat,title,note){
  const P=PERF[cat],inst=parts(this.key),cur=inst[cat]||P.options[0].id
  const rows=P.options.map(o=>{const st=S.perfState(this.key,this.spec,cat,o),sel=this.perfSel?.cat===cat&&this.perfSel.id===o.id
   if(st.state==='nofit')return ''
   const lock=st.state==='buy'?(st.lock||(st.missing?.length?'Needs '+st.missing.join(' + '):null)):(st.missing?.length?'Needs '+st.missing.join(' + '):null)
   const btn=st.state==='installed'?'<em class="inst">'+svg(ICON.check)+'Fitted</em>':lock?`<em class="lk">${svg(ICON.lock)}${ESC(lock)}</em>`:`<button class="ws-btn sm${st.state==='buy'?' ws-pri':''}" data-act="install" data-cat="${cat}" data-v="${o.id}" ${st.state==='buy'&&o.price>profile.rt?'disabled':''}>${st.state==='owned'?'Fit':fmt(o.price)+' RT'}</button>`
   return `<div class="ws-part r-${rarityOf(o.price)}${sel?' sel':''}${st.state==='installed'?' on':''}" ><button class="ws-pinfo" data-act="perfSel" data-cat="${cat}" data-v="${o.id}"><b>${ESC(o.name)}</b><small>${ESC(o.note||(o.price?'':'Factory specification'))}</small></button>${btn}</div>`}).join('')
  return sec(title,`<div class="ws-parts">${rows}</div>`,{note})
 }
 p_perf(){
  const tl=S.lockReason({gate:'tuning'})
  let h=`<div class="ws-dyno"><canvas id="wsDyno" width="760" height="300"></canvas><div class="ws-meters" id="wsMeters"></div></div>`
  if(tl)h+=`<p class="ws-lock">${svg(ICON.lock)}Performance tuning unlocks at ${tl}. Factory-level parts can still be fitted.</p>`
  for(const cat of PERF_ORDER){if(cat==='brakes'||cat==='suspension')continue;h+=this.perfBlock(cat,PERF[cat].name,cat==='exhaust'?'Exhaust options change the level and pops of the car\'s own recordings; the engine sound itself is never replaced.':'')}
  h+='<p class="ws-note">Select a part to preview it on the dyno and meters. Parts are bought once per car and can be refitted for free.</p>'
  return h
 }
 drawDynos(){
  const inst=parts(this.key),sel=this.perfSel,next=sel?{...inst,[sel.cat]:sel.id}:null
  if(sel&&PERF[sel.cat].options[0].id===sel.id)delete next[sel.cat]
  const stockP=this.measure(null,{},{}).p,nowM=this.measure(this.draft.stance,this.draft.body),nextM=next?this.measure(this.draft.stance,this.draft.body,next):null
  const stock=dynoCurve(stockP),now=dynoCurve(nowM.p),nx=nextM?dynoCurve(nextM.p):null
  const hpScale=this.spec.hp/Math.max(...stock.map(p=>p.hp))
  const cv=this.$('wsDyno');if(cv){const r=cv.getBoundingClientRect(),k=Math.max(1,Math.min(2,devicePixelRatio));cv.width=Math.round((r.width||380)*k);cv.height=Math.round((r.height||150)*k);drawDyno(cv.getContext('2d'),cv.width,cv.height,{stock,now,next:nx},{k,hpScale})}
  const scr=this.G?.screen?.userData
  if(scr?.ctx){scr.auto=false;drawDyno(scr.ctx,scr.canvas.width,scr.canvas.height,{stock,now,next:nx},{k:scr.canvas.width/700,hpScale,big:true});scr.texture.needsUpdate=true}
  const mt=this.$('wsMeters')
  if(mt){
   const st=this.measure(null,{},{}),a=meters(st),b=meters(nowM),c=nextM?meters(nextM):null
   const read={Acceleration:m=>m.sprint.toFixed(2)+' s',['Top speed']:m=>Math.round(m.top)+' km/h',Braking:m=>m.brake.toFixed(1)+' m',Handling:m=>(m.corner/9.81).toFixed(2)+' g',Power:m=>Math.round(m.p.hp)+' hp'}
   mt.innerHTML=Object.keys(b).map(k=>{const s=a[k],n=b[k],x=c?c[k]:n,lo=Math.min(n,x),hi=Math.max(n,x)
    return `<div class="ws-m"><span>${k}<b>${read[k](c?nextM:nowM)}</b></span><i><u style="width:${s}%"></u><s style="width:${lo}%"></s>${c&&x!==n?`<em class="${x>n?'up':'down'}" style="left:${lo}%;width:${hi-lo}%"></em>`:''}</i></div>`}).join('')
  }
 }

 // ---------- Builds ----------
 p_builds(){
  const bl=builds(this.key)
  let h=sec('Saved builds','<div class="ws-builds">'+bl.list.map((b,i)=>{const on=i===bl.active,c=b.cust||{}
   const tags=[c.wrap?.id&&WRAPS_BY_ID[c.wrap.id]?.name,c.wheels?.front?.id&&c.wheels.front.id!=='factory'&&WHEELS.find(w=>w.id===c.wheels.front.id)?.name,Object.keys(c.body||{}).length?Object.keys(c.body).length+' body parts':null,Object.keys(b.parts||{}).length?Object.keys(b.parts).length+' performance parts':null].filter(Boolean)
   return `<div class="ws-bl${on?' on':''}"><i class="ws-bsw" style="background:${c.wrap?wrapPreviewCSS(c.wrap.id,c.wrap):c.paint||'#3a3e44'}"></i><div><input data-bname="${i}" value="${ESC(b.name)}" maxlength="24" aria-label="Build name"><small>${ESC(tags.join(' · ')||'Factory look')}</small></div>
    <div class="ws-bact">${on?'<em class="inst">Active</em>':`<button class="ws-btn sm ws-pri" data-act="buildUse" data-i="${i}">Load</button>`}<button class="ws-btn sm" data-act="buildRen" data-i="${i}">Rename</button>${bl.list.length>1?`<button class="ws-btn sm ghost" data-act="buildDel" data-i="${i}">Delete</button>`:''}</div></div>`}).join('')+'</div>'+
   (bl.list.length<6?'<button class="ws-btn wide" data-act="buildNew">Save current setup as a new build</button>':''),
   {note:'Up to six builds per car. Loading a build refits everything you own for free; anything you no longer own is skipped. Performance parts are saved with each build.'})
  return h
 }

 // ---------- Driver ----------
 p_life(){
  let h=sec('Driver','<div class="ws-chips">'+CHARACTERS.map(c=>`<button data-act="char" data-v="${c.id}" aria-pressed="${profile.character===c.id}">${ESC(c.name)}</button>`).join('')+'</div>',{note:'Interim figures until the character models are supplied.'})
  h+=sec('Watches','<div class="ws-grid g2 store">'+WATCHES.map(w=>{const own=profile.owned.watch.includes(w.id),eq=profile.equip.watch===w.id
   return `<button class="ws-card r-${rarityOf(w.price)}${eq?' on':''}" data-act="buyItem" data-kind="watch" data-v="${w.id}" ${!own&&w.price>profile.rt?'disabled':''}><i class="ws-thumb"><canvas data-watch="${w.id}" width="160" height="160"></canvas></i><span class="ws-cn"><b>${ESC(w.name)}</b><small>${ESC(w.maker)} · ${ESC(w.note)}</small></span><span class="ws-cp">${eq?'<em class="own">Wearing</em>':priceTag(w.price,own,{free:'Free'})}</span></button>`}).join('')+'</div>',{note:'Original designs by fictional makers. Your watch shows on the driver in the cockpit.'})
  for(const slot of ['top','cap','shades','chain'])h+=sec({top:'Tops',cap:'Caps',shades:'Eyewear',chain:'Jewellery'}[slot],'<div class="ws-chips">'+WEAR.filter(w=>w.slot===slot).map(w=>{const own=profile.owned.wear.includes(w.id),eq=profile.equip[slot]===w.id
   return `<button data-act="buyItem" data-kind="wear" data-v="${w.id}" aria-pressed="${eq}" ${!own&&w.price>profile.rt?'disabled':''}>${w.color?`<i style="background:${w.color}"></i>`:''}${ESC(w.name)}${own?'':' · '+fmt(w.price)}</button>`}).join('')+'</div>')
  return h
 }
}
