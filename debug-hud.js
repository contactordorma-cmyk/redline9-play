// Developer HUD: F3 or ` (backquote) toggles. Shows live telemetry, camera, renderer state,
// the engine layers and one-shots currently sounding (with gain and playback rate) and a meter
// per mix bus. Reads window.__redline; costs nothing while hidden.
import {presets} from './graphics-presets.js?v=2'
const CAMS={0:'CHASE',1:'COCKPIT',2:'HOOD',3:'LOOK BACK',4:'BUMPER'}
const dbfs=x=>x>1e-5?20*Math.log10(x):-100
export function installDebugHud(get){
 let el=null,timer=0,frames=0,last=performance.now(),fps=0
 const count=()=>{frames++;if(el)requestAnimationFrame(count)}
 const css=`#rlDebug{position:fixed;left:10px;top:120px;z-index:9999;width:430px;max-height:calc(100vh - 140px);overflow:auto;
  background:rgba(8,10,14,.86);color:#d9e2ec;font:11px/1.35 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;padding:10px 12px;
  border:1px solid rgba(255,255,255,.12);border-radius:8px;pointer-events:none;backdrop-filter:blur(6px)}
  #rlDebug h4{margin:8px 0 3px;font-size:10px;letter-spacing:.12em;color:#8aa4bf;font-weight:600}
  #rlDebug .row{display:flex;justify-content:space-between;gap:8px;white-space:nowrap}
  #rlDebug .bar{position:relative;height:7px;background:#1b222b;border-radius:2px;flex:1;margin:4px 0 0 8px;overflow:hidden}
  #rlDebug .bar i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#2fbf71,#c9d12f 78%,#e5533d)}
  #rlDebug .bar b{position:absolute;top:0;bottom:0;width:2px;background:#fff}
  #rlDebug .dim{color:#7b8794}#rlDebug .hot{color:#ffb454}#rlDebug .ok{color:#7ee0a1}`
 const bar=(rms,peak)=>{const p=x=>Math.max(0,Math.min(100,(dbfs(x)+60)/60*100));return `<span class="bar"><i style="width:${p(rms)}%"></i><b style="left:${p(peak)}%"></b></span>`}
 const fmt=(n,d=0)=>Number.isFinite(n)?n.toFixed(d):'–'
 const short=s=>String(s||'').replace(/^.*\//,'').slice(0,34)
 const render=()=>{
  if(!el)return
  const now=performance.now();if(now-last>=500){fps=frames*1000/(now-last);frames=0;last=now}
  const R=get(),d=R?.drive,snd=R?.sound?.debug?.(),w=R?.world
  let h=''
  if(d){
   const S=d.spec||{}
   h+=`<h4>TELEMETRY · ${S.label||''}</h4>
   <div class="row"><span>RPM <b class="${d.limiter?'hot':''}">${fmt(d.rpm)}</b> / ${S.limit||''}</span><span>GEAR <b>${d.reverse?'R':d.gear}</b>${d.shiftTime>0?' <span class=hot>SHIFT</span>':''}</span><span>${fmt(d.speed*3.6)} km/h</span></div>
   <div class="row"><span>THR ${fmt(d.throttle*100)}%</span><span>BOOST ${fmt((d.boost||0)*(S.boost||0),2)} bar (${fmt((d.boost||0)*100)}%)</span><span>${d.braking?'<span class=hot>BRAKE</span>':'brake –'}</span></div>
   <div class="row"><span>slip ${fmt(d.slip,2)} skid ${fmt(d.skid,2)}</span><span>drift ${fmt((d.driftAngle||0)*57.3,1)}°</span><span>g ${fmt((d.surge||0)/9.81,2)}</span></div>
   <div class="row"><span>CAM <b>${CAMS[d.cam]||d.cam}</b> · ${snd?.view||''}</span><span>${d.tunnel?'tunnel':d.city?'city':'open road'}</span></div>`
  }
  if(w){
   const g=w.current===w.graphics?w.graphics:null,q=d?.settings?.quality??1
   h+=`<h4>RENDERER</h4><div class="row"><span>${g?'3D WebGL2':'2D compatibility'} · ${presets[q]?.name||q}</span><span>${fmt(fps,1)} fps</span>${g?`<span>${g.canvas.width}×${g.canvas.height}</span>`:''}</div>`
   if(g)h+=`<div class="row" style="white-space:normal"><span class="dim">${g.lowPower?'low-power materials':'physical materials'} · ${g.post?'post: '+g.post.composer.passes.filter(p=>p.enabled).map(p=>p.constructor.name.replace('Pass','')).join('›'):'no post'}</span></div>`
  }
  if(snd){
   h+=`<h4>AUDIO · ${snd.state} · ${snd.stems} stems · hero: ${snd.hero.join(' ')||'none'}</h4>`
   const lf=snd.lastFlutter
   h+=`<div class="row"><span>turbo shaft ${fmt(snd.shaft*100)}%</span><span>${lf?`last flutter ${lf.why} ${fmt((R.sound.ac.currentTime-lf.time)*1000)} ms ago`:'no flutter yet'}</span></div>`
   h+=`<h4>ENGINE LAYERS</h4>`+(snd.layers.length?snd.layers.sort((a,b)=>b.gain-a.gain).slice(0,8).map(l=>`<div class="row"><span class="${l.src==='hero'?'ok':''}">${short(l.label)}</span><span>×${fmt(l.rate,2)}</span><span>${fmt(dbfs(l.gain),1)} dB</span></div>`).join(''):'<div class=dim>none</div>')
   const shots=[...snd.beds,...snd.oneShots.map(o=>({...o,src:o.bus}))]
   h+=`<h4>BEDS / ONE-SHOTS</h4>`+(shots.length?shots.map(o=>`<div class="row"><span>${short(o.label)}</span><span class="dim">${o.src}</span><span>${fmt(dbfs(o.gain),1)} dB</span></div>`).join(''):'<div class=dim>none</div>')
   h+=`<h4>BUSES (RMS bar · peak tick, dBFS)</h4>`
   for(const [k,v] of Object.entries(snd.levels))h+=`<div class="row"><span style="width:62px">${k}</span>${bar(v.rms,v.peak)}<span style="width:72px;text-align:right" class="${v.peak>.89?'hot':''}">${fmt(dbfs(v.peak),1)}</span></div>`
  }
  el.innerHTML=h||'<div class=dim>waiting for game…</div>'
 }
 const toggle=()=>{
  if(el){el.remove();el=null;clearInterval(timer);return}
  if(!document.getElementById('rlDebugCss')){const s=document.createElement('style');s.id='rlDebugCss';s.textContent=css;document.head.append(s)}
  el=document.createElement('div');el.id='rlDebug';document.body.append(el)
  timer=setInterval(render,100);requestAnimationFrame(count);render()
 }
 window.addEventListener('keydown',e=>{
  if(e.code==='F3'||e.code==='Backquote'){e.preventDefault();e.stopPropagation();toggle()}
 },true)
 return {toggle,get open(){return !!el}}
}
