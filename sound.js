// Redline Nine audio engine.
//
// Telemetry-driven, multi-layer car audio built on the real recordings:
//   • every car keeps its legacy bank (orders.js slices and, for the 911, the five hash-locked band WAVs);
//   • hero cars (GT-R, Aventador SVJ, 911 GT3 RS) add the stems cut from the supplied recordings
//     (assets/audio/<car>/*.wav, described by assets/audio/stems.json) in a multi-band RPM blend;
//   • behaviour, levels and bindings come from assets/audio/audioConfig.json (commented).
//
// Signal flow
//   sources ─► bus (engine │ exhaust │ turbo │ driveline │ tyres │ air │ impacts │ ui) ─► perspective trim
//           ─► camera filter (cabin low-pass / exterior air) ─► room sends (early reflections, convolution)
//           ─► master: DC block ─► glue compressor ─► brick-wall limiter ─► trim ─► soft clip ─► output
// Each bus has an AnalyserNode for the debug HUD meters.
//
// Public API (unchanged): start(id) · prepare(id) · ignition(id) · update(drive, enabled) · select(id)
//                         fx(kind, data) · flyby(data) · one(key, gain, rate, offset)    + debug() for the HUD
import {orders} from './orders.js?v=11'
import {specs} from './power.js?v=10'
import {clamp} from './drive.js?v=10'
const bands=[6240,6960,7560,8280,7080]           // Porsche band WAVs (Tests/porsche-audio.sha256)
const BUSES=['engine','exhaust','turbo','driveline','tyres','air','impacts','ui']
let frameTC=0
function ramp(p,v,t,d=.026){p.setTargetAtTime(v,t,Math.max(d,frameTC))}
const db=x=>Math.pow(10,x/20)
const smooth=(e0,e1,x)=>{const t=clamp((x-e0)/(e1-e0));return t*t*(3-2*t)}

// Defaults used when assets/audio/audioConfig.json is missing or partial (kept in step with that file).
const DEFAULTS={
 master:{trimDb:-1.5,compressor:{thresholdDb:-14,ratio:5,kneeDb:12,attack:.004,release:.14},limiter:{thresholdDb:-3,release:.08},dcBlockHz:18},
 buses:{engine:0,exhaust:0,turbo:0,driveline:0,tyres:0,air:0,impacts:0,ui:0},
 perspective:{
  chase:{engine:0,exhaust:0,turbo:0,driveline:-4,tyres:0,air:0,lowpassHz:14100,cabin:0},
  cockpit:{engine:-1,exhaust:-5,turbo:-3,driveline:3,tyres:-4,air:-7,lowpassHz:'cabinTone',cabin:1},
  hood:{engine:1,exhaust:-3,turbo:1,driveline:-1,tyres:-1,air:2,lowpassHz:11500,cabin:0},
  bumper:{engine:-2,exhaust:-6,turbo:-2,driveline:-2,tyres:2,air:3,lowpassHz:9800,cabin:0},
  behind:{engine:0,exhaust:1,turbo:0,driveline:-4,tyres:0,air:-1,lowpassHz:14100,cabin:0},
 },
 pitchEq:{shelfHz:2300,lowHz:170,tiltDbPerOctave:4,lowDbPerOctave:2.2,maxDb:6},
 reverb:{seconds:1.5,open:.03,city:.12,tunnel:.32,showroom:.16,cabinSeconds:.09,cabin:.22},
 cars:{},shared:{}
}
const merge=(a,b)=>{if(!b||typeof b!=='object'||Array.isArray(b))return b??a;const o={...a};for(const k of Object.keys(b))if(!k.startsWith('_'))o[k]=merge(a?.[k],b[k]);return o}

// Procedural impulse responses: decaying stereo noise, darker as it decays, with sparse early taps.
function impulse(a,seconds,{pre=.012,damp=4200,taps=6,density=1}={}){
 const n=Math.max(1,Math.round(seconds*a.sampleRate)),b=a.createBuffer(2,n,a.sampleRate)
 for(let c=0;c<2;c++){
  const d=b.getChannelData(c);let lp=0
  for(let i=0;i<n;i++){
   const t=i/a.sampleRate,env=Math.exp(-6.9*t/seconds)*(t<pre?0:1)
   const k=Math.exp(-2*Math.PI*(damp*Math.exp(-2.2*t/seconds)+180)/a.sampleRate)
   lp=lp*k+(Math.random()*2-1)*(1-k)
   d[i]=lp*env*density
  }
  for(let j=0;j<taps;j++){const i=Math.round((pre+.004+Math.random()*.05)*a.sampleRate);if(i<n)d[i]+=(Math.random()*.5+.3)*(Math.random()<.5?-1:1)*Math.exp(-j*.35)}
  let peak=0;for(let i=0;i<n;i++)peak=Math.max(peak,Math.abs(d[i]));if(peak)for(let i=0;i<n;i++)d[i]/=peak*3
 }
 return b
}

export class AudioMotor{
 constructor(){
  this.exhaustGain=1;this.layers=[];this.banks=specs.map(()=>[]);this.starts=[];this.id=0;this.requests=[];this.effects=specs.map(()=>({}))
  this.hero=specs.map(()=>({}));this.cfg=DEFAULTS;this.gate={};this.state={};this.active=[]
 }
 async start(id=0){
  // The AudioContext is created synchronously inside the user gesture; everything else may await.
  if(!this.booting){
   this.ac=new (window.AudioContext||window.webkitAudioContext)()
   this.configReady=this.loadConfig()
   this.booting=this.boot()
  }
  this.ac.resume()
  await this.booting
  return this.prepare(id)
 }
 async boot(){
  const a=this.ac
  await this.configReady
  const C=this.cfg,node=(type,out)=>{const n=a['create'+type]();if(out)n.connect(out);return n}
  const filter=(out,type,f,q=.6)=>{let n=node("BiquadFilter",out);n.type=type;n.frequency.value=f;n.Q.value=q;return n}
  // ---- master chain: DC block → glue compressor → limiter → trim → soft clip --------------------
  const safety=node('WaveShaper',a.destination),curve=new Float32Array(4097)
  for(let j=0;j<curve.length;j++){
   let x=j/2048-1
   curve[j]=Math.abs(x)<=.68?x:Math.sign(x)*(.68+.235*Math.tanh((Math.abs(x)-.68)/.235))
  }
  safety.curve=curve;safety.oversample='2x'
  this.meterOut=node('Analyser');this.meterOut.fftSize=1024;safety.connect(this.meterOut)
  const master=node('Gain',safety);master.gain.value=.84*db(C.master.trimDb+1.5)
  const lim=node('DynamicsCompressor',master);lim.threshold.value=C.master.limiter.thresholdDb;lim.ratio.value=20;lim.knee.value=0;lim.attack.value=.001;lim.release.value=C.master.limiter.release
  const cc=C.master.compressor,comp=node("DynamicsCompressor",lim);comp.threshold.value=cc.thresholdDb;comp.ratio.value=cc.ratio;comp.knee.value=cc.kneeDb;comp.attack.value=cc.attack;comp.release.value=cc.release
  const dc=filter(comp,'highpass',C.master.dcBlockHz,.707)
  // TOTALED muffle: a low-pass that sits at Nyquist (an exact pass-through) except during the wreck.
  this.muf=filter(dc,'lowpass',a.sampleRate/2,.5);this.mufOut=master
  this.all=node("Gain",this.muf);this.all.gain.value=0
  // ---- camera perspective: overall low-pass (cabin) + cabin boom shelf ---------------------------
  const boom=filter(this.all,'lowshelf',150);boom.gain.value=0;this.boom=boom
  this.tone=filter(boom,"lowpass",14000)
  // ---- buses ---------------------------------------------------------------------------------------
  this.bus={};this.meter={}
  for(const k of BUSES){
   const g=node('Gain',this.tone);g.gain.value=db(C.buses[k]??0)
   const m=node('Analyser');m.fftSize=512;g.connect(m)
   this.bus[k]=g;this.meter[k]=m
  }
  // engine envelope: ignition-cut dips are scheduled here by fx() so update() never fights them
  this.cutGain=node('Gain',this.bus.engine)
  this.fire=node("Gain",this.cutGain);this.fire.gain.value=.05
  // ---- room: the original early-reflection network plus a convolution send ----------------------
  const delay=node('Delay',this.tone);delay.delayTime.value=.073
  this.echo=node('Gain',delay);this.fire.connect(this.echo)
  this.returnGain=node('Gain',delay);this.returnGain.gain.value=.04
  const reflections=filter(this.returnGain,'lowpass',4100)
  delay.connect(reflections)
  this.delay=delay
  const early=node('Delay',this.tone);early.delayTime.value=.029
  this.near=node('Gain',early);this.near.gain.value=0;this.fire.connect(this.near)
  this.verb=node('Convolver',this.tone);this.verb.buffer=impulse(a,C.reverb.seconds,{pre:.018,damp:3600})
  this.verbSend=node('Gain',this.verb);this.verbSend.gain.value=0
  this.cabin=node('Convolver',this.tone);this.cabin.buffer=impulse(a,C.reverb.cabinSeconds,{pre:.002,damp:2600,taps:10})
  this.cabinSend=node('Gain',this.cabin);this.cabinSend.gain.value=0
  for(const k of ['engine','exhaust','turbo','tyres','impacts']){this.bus[k].connect(this.verbSend);this.bus[k].connect(this.cabinSend)}
  const gains=(out=this.fire)=>{const g=node('Gain',out);g.gain.value=0;return g}
  // ---- procedural glue (kept from the original engine; each now feeds its own bus) ----------------
  let re=new Float32Array(111),im=new Float32Array(111)
  for(let i=1;i<111;i++){
   const v=(i%6===0?1:i%3===0?.37:i%2===0?.15:.062)/Math.pow(1+i*.054,1.45)
   im[i]=v*Math.cos(i*.48);re[i]=v*Math.sin(i*.48)
  }
  this.body=gains();this.crank=node("Oscillator",filter(this.body,"lowpass",1250));this.crank.setPeriodicWave(a.createPeriodicWave(re,im));this.crank.frequency.value=8;this.crank.start()
  this.whine=gains(this.bus.driveline);this.trans=node("Oscillator",this.whine);this.trans.type="triangle";this.trans.start()
  const noise=this.noise=a.createBuffer(1,Math.round(a.sampleRate*2.1),a.sampleRate),n=noise.getChannelData(0)
  for(let i=0;i<n.length;i++)n[i]=Math.random()*2-1
  const hiss=(out,f,q)=>{const g=node('Gain',out);g.gain.value=0;const b=node('BufferSource',filter(g,'bandpass',f,q));b.buffer=noise;b.loop=true;b.start();return g}
  this.v12=gains();this.harm=node("Oscillator",this.v12);this.harm.setPeriodicWave(a.createPeriodicWave(new Float32Array(9),new Float32Array([0,.81,.37,.3,.14,.055,.06,.036,.015])));this.harm.start()
  // turbo: compressor whistle (fundamental + blade-pass partial) and charge-air hiss, on the turbo bus
  this.spool=gains(this.bus.turbo);this.turbo=node('Oscillator',this.spool);this.turbo.start()
  this.spool2=gains(this.bus.turbo);this.turbo2=node('Oscillator',filter(this.spool2,'bandpass',6000,1.2));this.turbo2.type='triangle';this.turbo2.start()
  this.pressure=hiss(this.bus.turbo,3700,2.9)
  this.intake=hiss(this.fire,730,1.3);this.wind=hiss(this.bus.air,480,.52);this.tire=hiss(this.bus.tyres,1640,7)
  this.v8=gains();this.camshaft=node('Oscillator',filter(this.v8,'lowpass',785))
  const co=new Float32Array(49),si=new Float32Array(49)
  for(let i=1;i<49;i++){
   const strength=(i%8===0?1:i%4===0?.68:i%2===0?.27:.146)/(1+.073*i)**1.66
   co[i]=Math.cos(i*.15)*strength;si[i]=Math.sin(i*.15)*strength
  }
  this.camshaft.setPeriodicWave(a.createPeriodicWave(co,si));this.camshaft.start()
  // straight-cut gear whine: mesh fundamental + 2nd/3rd harmonic with sidebands (driveline bus)
  const gw=new Float32Array(8),gwi=new Float32Array([0,1,.0,.42,.0,.16,.0,.05])
  this.gearWhine=gains(this.bus.driveline);this.gearOsc=node('Oscillator',filter(this.gearWhine,'bandpass',1800,.45));this.gearOsc.setPeriodicWave(a.createPeriodicWave(gw,gwi));this.gearOsc.start()
  this.gearWhine2=gains(this.bus.driveline);this.gearOsc2=node('Oscillator',this.gearWhine2);this.gearOsc2.type='sine';this.gearOsc2.start()
  // looped shared beds (tyre squeal/scrub, wind, road) are created after the shared stems load
  this.beds={}
  this.sharedReady=this.loadShared().catch(e=>console.warn('Shared audio',e))
  this.live=true
 }
 async loadConfig(){
  const get=async f=>{try{const r=await fetch(f);return r.ok?await r.json():null}catch{return null}}
  const [cfg,manifest]=await Promise.all([get('assets/audio/audioConfig.json'),get('assets/audio/stems.json')])
  this.cfg=merge(DEFAULTS,cfg||{})
  const list=Array.isArray(manifest)?manifest:manifest?.stems||[]
  this.manifest=list.filter(s=>s&&s.file&&!(this.cfg.disabledStems||[]).includes(s.file))
 }
 async decode(file){
  const r=await fetch(file);if(!r.ok)throw Error('Audio unavailable '+file)
  return this.ac.decodeAudioData(await r.arrayBuffer())
 }
 async loadShared(){
  const shared=this.manifest.filter(s=>s.car==='shared')
  const bufs=await Promise.all(shared.map(s=>this.decode('assets/audio/'+s.file).then(b=>[s,b]).catch(()=>null)))
  this.shared={}
  for(const x of bufs){if(!x)continue;const [s,b]=x;(this.shared[s.role]??=[]).push({buf:b,stem:s})}
  // continuous beds: one looping source each, gain driven from update()
  const a=this.ac
  for(const [role,bus] of [['tyre_squeal','tyres'],['tyre_scrub','tyres'],['burnout','tyres'],['wind_ext','air'],['wind_int','air'],['road_int','air']]){
   const item=this.shared[role]?.[0];if(!item)continue
   const g=a.createGain();g.gain.value=0;g.connect(this.bus[bus])
   const s=a.createBufferSource();s.buffer=item.buf;s.loop=true;s.connect(g);s.start(a.currentTime,Math.random()*item.buf.duration)
   this.beds[role]={gain:g,src:s,file:item.stem.file,level:0}
  }
 }
 prepare(id){
  if(!this.requests[id])this.requests[id]=this.load(id).catch(e=>{this.requests[id]=null;console.warn("Voice bank",e)})
  return this.requests[id]
 }
 carCfg(id=this.id){return this.cfg.cars?.[specs[id].key]||{}}
 async load(id){
  await this.booting
  const a=this.ac,name=specs[id].key
  const wave=async file=>this.decode(file+'.wav')
  // rpm = position in the crossfade chain; pitchRpm = the engine speed actually in the recording
  const layer=(buf,rpm,mode,src='legacy',label='',pitchRpm=rpm)=>{
   const level=a.createGain();level.gain.value=0;level.connect(this.fire)
   // pitch-shift EQ compensation: a high-shelf and low-shelf countering the spectral tilt of playbackRate
   const hi=a.createBiquadFilter();hi.type='highshelf';hi.frequency.value=this.cfg.pitchEq.shelfHz;hi.gain.value=0
   const lo=a.createBiquadFilter();lo.type='lowshelf';lo.frequency.value=this.cfg.pitchEq.lowHz;lo.gain.value=0
   hi.connect(lo);lo.connect(level)
   // Keep decoded data for instant reselection, run source nodes only for the active car.
   this.banks[id].push({buf,level,rpm,pitchRpm,mode,src,label,eqHi:hi,eqLo:lo,input:hi})
  }
  if(!id){
   const old=await Promise.all(bands.map(wave));old.forEach((b,i)=>layer(b,bands[i],'rs','legacy','911 band '+bands[i]))
  }else{
   const voice=wave('samples/'+name+'-orders')
   // Retain the earlier low-speed takes on the six and twelve cylinder cars.
   const extra=id===1?['s',5]:id===2?['s',0,5]:[]
   const [samples,...lower]=await Promise.all([voice,...extra.map(i=>wave('samples/'+name+i))])
   if(lower.length){
    this.starts[id]=lower[0]
    if(id===2)layer(lower[1],900,'pull','legacy','gtr0 900')
    layer(lower.at(-1),id===1?2400:1960,'coast','legacy',name+'5 coast')
   }
   for(let {key,s,n,rpm} of orders[name]){
    const start=Math.round(s*samples.sampleRate/32000),length=Math.round((s+n)*samples.sampleRate/32000)-start
    const b=a.createBuffer(1,length,samples.sampleRate)
    b.copyToChannel(samples.getChannelData(0).subarray(start,start+length),0)
    if(key==='start')this.starts[id]=b
    else if(rpm)layer(b,rpm,key,'legacy',`orders ${key} ${rpm}`)
    else (this.effects[id][key]??=[]).push(b)
   }
  }
  // ---- hero stems from the supplied recordings ----------------------------------------------------
  const mine=this.manifest.filter(s=>s.car===name)
  const loaded=await Promise.all(mine.map(s=>this.decode('assets/audio/'+s.file).then(b=>[s,b]).catch(e=>{console.warn('Stem',s.file,e.message);return null})))
  const hero=this.hero[id]
  for(const x of loaded){
   if(!x)continue
   const [s,b]=x,role=s.role
   if(s.loop&&(role==='pull'||role==='coast'||role==='idle')&&s.rpm){
    const pr=s.recordedRpm||s.rpm
    if(role==='idle'){layer(b,s.rpm,'pull','hero',s.file,pr);layer(b,s.rpm,'coast','hero',s.file,pr)}
    else layer(b,s.rpm,role,'hero',s.file,pr)
   }else(hero[role]??=[]).push({buf:b,stem:s})
  }
  if(hero.start?.length)this.starts[id]=hero.start[0].buf
  const heroLayers=this.banks[id].filter(l=>l.src==='hero')
  this.bandInfo=this.bandInfo||[]
  this.bandInfo[id]=heroLayers.length?{lo:Math.min(...heroLayers.map(l=>l.rpm)),hi:Math.max(...heroLayers.map(l=>l.rpm))}:null
  for(const src of ['legacy','hero'])for(let group of ['pull','coast']){
   const sorted=this.banks[id].filter(l=>l.mode===group&&l.src===src).sort((x,y)=>x.rpm-y.rpm)
   sorted.forEach((l,j)=>{l.lo=sorted[j-1]?.rpm;l.hi=sorted[j+1]?.rpm})
  }
 }
 // Legacy one-shot from orders.js effects (pop, flutter, dv, shift, blip …)
 one(key,v,rate=1,offset=0,bus='exhaust'){
  const banks=this.effects[this.id][key]
  if(!banks)return false
  this.play(banks[Math.floor(Math.random()*banks.length)],v,rate,offset,bus,'legacy '+key)
  return true
 }
 // Hero one-shot by role, for the current car or the shared set; avoids repeating the last take.
 stem(role,v,rate=1,offset=0,bus='exhaust',shared=false){
  const list=(shared?this.shared:this.hero[this.id])?.[role]
  if(!list?.length)return false
  const key=(shared?'s:':this.id+':')+role
  let i=Math.floor(Math.random()*list.length);if(list.length>1&&i===this.gate['last'+key])i=(i+1)%list.length
  this.gate['last'+key]=i
  this.play(list[i].buf,v*db(list[i].stem.trimDb||0),rate,offset,bus,list[i].stem.file)
  return true
 }
 play(buf,v,rate,offset,bus,label){
  const a=this.ac,t=a.currentTime+offset,s=a.createBufferSource(),g=a.createGain()
  s.buffer=buf;s.playbackRate.value=rate
  // 2 ms fade-in and 4 ms fade-out, so a slice that starts or ends off zero can never click
  const dur=buf.duration/rate
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.002)
  g.gain.setValueAtTime(v,t+Math.max(.002,dur-.004));g.gain.linearRampToValueAtTime(0,t+dur)
  s.connect(g);g.connect(this.bus[bus]||this.tone);if(bus==='exhaust'||bus==='engine')g.connect(this.echo);s.start(t)
  const rec={label,bus,gain:v,until:a.currentTime+offset+buf.duration/rate}
  this.active.push(rec);if(this.active.length>24)this.active.shift()
 }
 // Fade the engine-start one-shot out instead of cutting it mid-waveform (a hard stop is an audible click).
 stopStarter(){
  const s=this.starter;if(!s)return
  const t=this.ac.currentTime;ramp(s.out.gain,0,t,.008);try{s.stop(t+.05)}catch{}
  this.starter=null
 }
 ignition(id){
  if(!this.live)return
  this.select(id);this.stopStarter()
  const a=this.ac
  if(this.starts[id]){
   const v=a.createGain();v.gain.value=.64;v.connect(this.bus.engine)
   const s=this.starter=a.createBufferSource();s.buffer=this.starts[id];s.out=v;s.connect(v);s.start()
  }else this.fx('start')
 }
 update(d,enabled){
  const a=this.ac;if(!a||!this.live)return
  const t=a.currentTime
  // Smooth over the real update interval so slow or uneven frames glide instead of stair-stepping.
  const gap=this.lastUpdate?Math.min(.25,Math.max(0,t-this.lastUpdate)):0;this.lastUpdate=t
  this.gap=this.gap?this.gap*.8+gap*.2:gap;frameTC=Math.min(.06,this.gap*.45)
  ramp(this.all.gain,enabled?.79:0,t,.045)
  this.telemetry=d
  if(!enabled)return
  const S=d.spec,gen2=S.gen>1,v=d.speed/82,r=d.rpm/d.spec.limit,th=d.throttle,load=.29+.71*th
  const C=this.cfg,car=this.carCfg(d.id),st=this.state
  this.select(d.id)
  // ---- perspective by camera ----------------------------------------------------------------------
  const view=d.cam===1?'cockpit':d.cam===2?'hood':d.cam===4?'bumper':d.cam===3?'behind':'chase'
  const P=C.perspective[view]||C.perspective.chase,interior=view==='cockpit'
  const place=car.enginePosition||'front'
  // a front engine is right under the hood camera; a mid/rear engine is far from it and from the bumper
  const engineNear=(view==='hood'||view==='bumper')?(place==='front'?2:-4):0
  this.view=view
  for(const k of BUSES)ramp(this.bus[k].gain,db((C.buses[k]??0)+(P[k]??0)+(k==='engine'?engineNear:0)),t,.06)
  const lp=P.lowpassHz==='cabinTone'?(car.cabinToneHz||S.cabinTone):P.lowpassHz
  ramp(this.tone.frequency,lp||14100,t,.05);ramp(this.boom.gain,interior?(car.cabinBoomDb??4):0,t,.08)
  const room=d.showroom?.42:d.tunnel?1.55:d.city?d.roam?.89:.75:.09
  ramp(this.returnGain.gain,room*.34,t,.14);ramp(this.near.gain,room*.19,t,.082)
  ramp(this.delay.delayTime,.071+.068*room,t,.36)
  const R=C.reverb,space=d.showroom?R.showroom:d.tunnel?R.tunnel:d.city?R.city:R.open
  ramp(this.verbSend.gain,interior?space*.35:space,t,.2);ramp(this.cabinSend.gain,interior?R.cabin:0,t,.1)
  // ---- engine -------------------------------------------------------------------------------------
  const pitch=d.rpm*(1+.002*Math.sin(d.time*38)+.001*Math.sin(d.time*28))
  ramp(this.fire.gain,(d.total?.014:.45+r*.38)*(d.launch?.81+.18*Math.cos(d.time*47):1)*(d.cut>.065?(gen2?.42:.2):d.shiftTime>.058?(gen2?.62:.4):1)*(S.exhaustGain||1)*db(car.engineTrimDb||0),t,d.cut>.065?.012:.022)
  ramp(this.crank.frequency,pitch/(d.id===1?60:120),t,.012)
  ramp(this.harm.frequency,pitch/10,t,.011)
  ramp(this.v12.gain,d.id===1?(.043+.169*r**2)*load:0,t)
  // turbo: the shaft has inertia (spools behind boost, coasts down after lift); whistle and hiss follow it
  const T=car.turbo||{},boost=clamp(d.boost||0)
  st.shaft=(st.shaft??0)+(boost-(st.shaft??0))*(1-Math.exp(-(gap||.012)*(boost>(st.shaft??0)?T.spoolRate??5:T.coastRate??1.6)))
  const sh=st.shaft,wf=T.whistleMinHz??920,wF=T.whistleMaxHz??4730
  ramp(this.turbo.frequency,wf+(wF-wf)*Math.pow(sh,.8),t,.05)
  ramp(this.spool.gain,(T.whistleGain??.043)*sh*sh*(.45+.55*th),t)
  ramp(this.turbo2.frequency,(wf+(wF-wf)*Math.pow(sh,.8))*1.5,t,.05)
  ramp(this.spool2.gain,(T.bladeGain??0)*sh*sh*th,t)
  ramp(this.pressure.gain,(T.hissGain??.36)*(d.boost||0)*(.6+.4*th),t)
  // generic transmission whine for every car, replaced on cars with a straight-cut gearbox profile
  const G=car.gearWhine
  ramp(this.trans.frequency,135+d.speed*17,t)
  ramp(this.whine.gain,G?0:v*.048+(S.hybrid?.035*th*clamp(1-v*1.6):0),t)
  if(G){
   // mesh frequency of the engaged pair: input-shaft rev/s × teeth of that gear; louder with speed and |torque|
   const gear=clamp(d.gear||1,1,S.ratio.length),teeth=(G.teeth||[])[gear-1]||G.defaultTeeth||24
   const mesh=d.rpm/60*teeth,torqueAbs=clamp(Math.abs(th-.12*(1-th))+Math.abs(d.surge||0)/14)
   const lvl=(G.baseGain??.03)*clamp(d.speed/(G.fullSpeed??45))*(1-(G.torqueShare??.6)+(G.torqueShare??.6)*torqueAbs)*(d.cut>.065||d.shiftTime>.04?.25:1)
   ramp(this.gearOsc.frequency,mesh,t,.012);ramp(this.gearWhine.gain,lvl,t,.03)
   // final-drive (ring and pinion) whine tracks road speed only
   const wheelHz=d.speed/(2*Math.PI*S.wheel),fd=wheelHz*(G.ringTeeth??41)
   ramp(this.gearOsc2.frequency,fd,t,.02);ramp(this.gearWhine2.gain,lvl*(G.finalDriveShare??.35)*clamp(d.speed/30),t,.04)
  }else{ramp(this.gearWhine.gain,0,t);ramp(this.gearWhine2.gain,0,t)}
  ramp(this.body.gain,gen2?0:(.13+.61*load)*(1-.84*r)*(car.crankGlue??1),t)
  ramp(this.camshaft.frequency,pitch/120,t,.013)
  ramp(this.v8.gain,S.synthV8*(.89+.37*load)*(1-.6*r),t,.04)
  ramp(this.intake.gain,.16*load*(.27+r),t)
  // ---- air, road and tyres ------------------------------------------------------------------------
  const bed=(role,target,tc=.05,rate)=>{const b=this.beds[role];if(!b)return false;b.level=target;ramp(b.gain.gain,target,t,tc);if(rate)ramp(b.src.playbackRate,rate,t,.08);return true}
  const sharedCfg=C.shared||{},Wc=sharedCfg.wind||{},Rc=sharedCfg.road||{},Tc=sharedCfg.tyres||{}
  const windExt=bed('wind_ext',interior?0:(Wc.extGain??.5)*v*v,.08,.85+.3*clamp(v))
  const windInt=bed('wind_int',interior?(Wc.intGain??.45)*v*v:0,.08,.9+.2*clamp(v))
  bed('road_int',interior?(Rc.intGain??.35)*clamp(d.speed/40)*(d.offroad?1.6:1):(Rc.extGain??0)*clamp(d.speed/40),.08,.8+.35*clamp(v))
  ramp(this.wind.gain,(windExt||windInt?(Wc.synthWithStems??.15):1)*.38*v*v,t)
  const drift=Math.abs(d.driftAngle||0)*clamp(d.speed/10)
  const squeal=clamp((d.skid||0)*(Tc.skid??.55)+(d.slip||0)*(Tc.slip??.5)+drift*(Tc.drift??.7))
  const scrub=clamp((d.skid||0)*.8+Math.abs(+d.lateral||0)*.05)*clamp(d.speed/12)
  const burn=d.launch||((d.rearSpin||0)>.3&&d.speed<18)?clamp((d.rearSpin||0)*1.2+(d.launch?.4:0)):0
  const hasSqueal=bed('tyre_squeal',(Tc.squealGain??.55)*squeal*squeal,.04,.9+.25*squeal+.1*clamp(d.slip))
  bed('tyre_scrub',(Tc.scrubGain??.35)*scrub*(1-squeal),.06)
  bed('burnout',(Tc.burnoutGain??.6)*burn,.05)
  ramp(this.tire.gain,(hasSqueal?(Tc.synthWithStems??.3):1)*Math.min(.75,d.skid*.35+d.slip*.46+drift*.55),t)
  ramp(this.echo.gain,room*.273+.035,t)
  // ---- overrun crackle (exhaust) ---------------------------------------------------------------------
  const K=car.crackle
  if(K&&!d.total&&th<.08&&r>(K.minRpmFrac??.55)&&d.speed>3){
   const rate=(K.perSecond??3)*smooth(K.minRpmFrac??.55,.95,r)
   if(Math.random()<rate*(gap||.012))this.crackle(K.gain??.35,1)
  }
  // ---- engine layers: legacy and hero sets blended by RPM band --------------------------------------
  const pos=clamp((d.rpm-5600)/940,0,3)
  const torque=th*(d.free?.73:d.launch?.77:1)*(.83+.17*d.boost)*(1-.13*(d.shiftTime>0)+.08*clamp(d.surge/10))
  const overrun=(1-th)*clamp((r-.136)*4.4)
  const E=car.engine||{},band=this.bandInfo?.[d.id],fade=E.crossfadeRpm??600
  let heroW=0
  if(band&&E.source!=='legacy'){
   const lo=E.heroBand?.[0]??band.lo,hi=E.heroBand?.[1]??band.hi
   heroW=E.source==='hero'?1:smooth(lo-fade,lo,d.rpm)*(1-smooth(hi,hi+fade,d.rpm))
   if(d.rpm<lo&&!this.layers.some(l=>l.src==='legacy'&&l.mode!=='rs'&&l.rpm<=lo))heroW=1   // nothing below: hold the hero idle
  }
  const legacyW=Math.sqrt(Math.max(0,1-heroW*heroW)),heroTrim=db(E.heroTrimDb||0),legacyTrim=db(E.legacyTrimDb||0)
  const PE=C.pitchEq,[pmin,pmax]=E.pitchRange||[.29,3.12]
  const act=[]
  this.layers.forEach((bank,i)=>{
   const {level,rpm,mode,lo,hi,buf,src,pitchRpm}=bank
   const setW=src==='hero'?heroW*heroTrim:legacyW*legacyTrim
   if(!bank.osc&&setW>.001){
    const source=bank.osc=a.createBufferSource()
    source.loop=true;source.buffer=buf;source.playbackRate.value=clamp(pitch/pitchRpm,.08,3.12)
    source.connect(bank.input);source.start(t,buf.duration*Math.random())
   }
   const osc=bank.osc;if(!osc)return
   let w
   if(mode==='rs'){
    w=(i===4?.68*(1-th)+.08:Math.cos(Math.min(1,Math.abs(i-pos))*Math.PI/2)*(.5+.61*th))*(.35+.65*clamp((r-.12)*2.1))
   }else{
    // Constant-power adjacent ranges in log RPM, with a separate negative-load bus.
    let next=d.rpm<rpm?lo:hi,u=next?clamp(Math.log(d.rpm/rpm)/Math.log(next/rpm)):0
    const weight=Math.cos(u*Math.PI*.5)
    w=weight*(mode==='pull'?(.92+.64*torque-.57*overrun):overrun*.86)
    w*=d.id===1?.91:1.06
   }
   w*=setW
   const rate=clamp(pitch/pitchRpm,mode==='rs'?.08:src==='hero'?pmin:.29,src==='hero'?pmax:3.12)
   ramp(osc.playbackRate,rate,t,.012)
   ramp(level.gain,w,t,d.shiftTime?.02:.035)
   // spectral tilt compensation against the pitch shift (formant drift): brighter when sped up → cut highs
   const oct=Math.log2(rate),hiDb=clamp(-PE.tiltDbPerOctave*oct,-PE.maxDb,PE.maxDb),loDb=clamp(PE.lowDbPerOctave*oct,-PE.maxDb,PE.maxDb)
   if(Math.abs(hiDb-(bank.hiDb??0))>.25){ramp(bank.eqHi.gain,hiDb,t,.05);bank.hiDb=hiDb}
   if(Math.abs(loDb-(bank.loDb??0))>.25){ramp(bank.eqLo.gain,loDb,t,.05);bank.loDb=loDb}
   if(w>.02)act.push({label:bank.label,gain:w,rate,src})
   // stop sources whose whole set has faded out, to keep the voice count low
   if(setW<=.001&&w<=.001){osc.stop(t+.12);bank.osc=null}
  })
  this.layerState=act
  st.lastThrottle=th
 }
 select(id){
  if(this.id===id&&this.layers===this.banks[id])return
  for(const b of this.layers){
   ramp(b.level.gain,0,this.ac.currentTime,.009)
   if(b.osc){b.osc.stop(this.ac.currentTime+.055);b.osc=null}
  }
  if(id!==this.id)this.stopStarter()
  this.id=id;this.layers=this.banks[id]
 }
 flyby(data){
  const a=this.ac,t=a.currentTime,v=clamp(data[2]||18,3,99),gap=Math.max(1.2,data[1])
  const b=a.createBufferSource(),pan=a.createStereoPanner?.(),out=a.createGain(),f=a.createBiquadFilter()
  b.buffer=this.noise;f.type='bandpass';f.Q.value=.84;b.connect(f);f.connect(out)
  if(pan){out.connect(pan);pan.connect(this.bus.air)}else out.connect(this.bus.air)
  const len=clamp(12/v,.24,.85)
  for(let j=0;j<=28;j++){
   const pos=(j/28-.41)*len*v,dist=Math.hypot(pos,gap),radial=v*pos/dist,tm=t+j/28*len
   f.frequency.linearRampToValueAtTime(843*343/(343+radial),tm)
   out.gain.linearRampToValueAtTime(Math.sin(Math.PI*j/28)*Math.min(.78,v*.021)*2.3/dist,tm)
   pan?.pan.linearRampToValueAtTime(.97*data[0]*gap/dist,tm)
  }
  b.start(t);b.stop(t+len+.01)
 }
 // A short burst of exhaust crackle: hero pop takes at random rates, spaced irregularly.
 crackle(gain,count){
  const a=this.ac
  for(let i=0,off=0;i<count;i++){
   off+=.022+Math.random()*.07
   const rate=1.05+Math.random()*.55,g=gain*(.55+Math.random()*.45)
   if(!this.stem('pop',g,rate,off,'exhaust'))this.one('pop',g*.8,rate,off,'exhaust')
  }
 }
 // Ignition cut: a scheduled dip on the engine envelope (sharp attack, quick recovery).
 dip(depthDb,hold,release){
  const p=this.cutGain.gain,t=this.ac.currentTime
  p.cancelScheduledValues(t);p.setValueAtTime(p.value,t)
  p.linearRampToValueAtTime(db(depthDb),t+.005);p.setValueAtTime(db(depthDb),t+.005+hold);p.linearRampToValueAtTime(1,t+.005+hold+release)
 }
 // Turbo flutter / compressor surge ("stu-tu-tu") — recording when present, procedural glue under it.
 flutter(intensity,why){
  const a=this.ac,T=this.carCfg().turbo||{},F=T.flutter||{}
  const now=a.currentTime,gateS=(F.gateMs??90)/1000
  if(now-(this.gate.flutter??-1)<gateS)return false      // minimal anti-overlap gate only
  this.gate.flutter=now;this.lastFlutter={time:now,why,intensity}
  const k=clamp(Math.max(intensity,F.minIntensity??.5),0,1.2)
  const rec=this.stem('flutter',(F.gain??.7)*k,.97+Math.random()*.08,0,'turbo')||this.one('flutter',.7*k,.98+Math.random()*.14,0,'turbo')
  const glue=rec?(F.synthWithStem??.45):1
  let t=now
  const pulse=(freq,end,duration,vol,noise)=>this.pulse(t,freq,end,duration,vol,noise,0,'turbo')
  pulse(6500,1900,.29,.51*k*glue,true)
  for(let i=0;i<3+Math.round(6*k);i++){
   t+=.051+i*.009;const g=Math.exp(-i*.27)*k*glue
   pulse(1830-i*103,335,.068,g*1.26,true);pulse(523-i*25,189,.067,g*.185)
  }
  return true
 }
 pulse(t,freq,end,duration,vol,noise=false,side=0,bus='impacts'){
  const a=this.ac,g=a.createGain(),f=a.createBiquadFilter()
  let s=noise?a.createBufferSource():a.createOscillator()
  if(noise){s.buffer=this.noise;f.type="lowpass";f.Q.value=.7}else f.frequency.value=1200
  let p=noise?f.frequency:s.frequency;p.setValueAtTime(freq,t);p.exponentialRampToValueAtTime(end,t+duration)
  s.connect(f).connect(g)
  const out=this.bus[bus]||this.tone
  if(side&&a.createStereoPanner){const pan=a.createStereoPanner();g.connect(pan).connect(out);pan.pan.value=side}else g.connect(out)
  const peak=side?duration*.18:.003
  g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+peak);g.gain.exponentialRampToValueAtTime(.0001,t+duration)
  s.start(t);s.stop(t+duration+.02)
 }
 // The world goes dull after a wreck (the impact itself stays sharp), with a faint ringing in the ears.
 muffle(on){
  const a=this.ac,f=this.muf?.frequency;if(!a||!f)return
  const t=a.currentTime,ny=a.sampleRate/2
  f.cancelScheduledValues(t);f.setValueAtTime(Math.min(ny,Math.max(40,f.value)),t)
  if(on){
   f.setValueAtTime(ny,t+.42);f.exponentialRampToValueAtTime(2400,t+.62);f.exponentialRampToValueAtTime(480,t+1.5)
   if(this.live){
    const o=a.createOscillator(),g=a.createGain();o.frequency.value=3650;g.gain.value=0;o.connect(g);g.connect(this.mufOut)
    g.gain.setValueAtTime(0,t+.5);g.gain.linearRampToValueAtTime(.011,t+.9);g.gain.exponentialRampToValueAtTime(.0004,t+4.6)
    o.start(t+.5);o.stop(t+4.7);o.onended=()=>{o.disconnect();g.disconnect()}
   }
  }else{f.exponentialRampToValueAtTime(ny*.98,t+.3);f.setValueAtTime(ny,t+.31)}
 }
 fx(kind,data){
  let a=this.ac;if(!a||!this.live)return
  data=Number.isFinite(+data)||Array.isArray(data)?data:1
  let t=a.currentTime
  const car=this.carCfg(),T=car.turbo,d=this.telemetry
  const pulse=(freq,end,duration,vol,noise=false,side=0,bus='impacts')=>this.pulse(t,freq,end,duration,vol,noise,side,bus)
  if(kind==='dv'){
   if(!this.stem('bov',.42*data,1,0,'turbo'))this.one('dv',.38*data,1,0,'turbo')
   pulse(5900,1400,.237,.38*data,true,0,'turbo')
  }
  if(kind==='shift'){
   const up=data>0,S=car.shift||{}
   // engine note: sharp ignition cut on the upshift, blip on the downshift
   if(up)this.dip(S.cutDb??-12,(S.cutHoldMs??38)/1000,(S.cutReleaseMs??45)/1000)
   const heroShift=up?this.stem('shift',S.gain??.45,.97+Math.random()*.09,0,'exhaust'):this.stem('blip',(car.blip?.gain??.5),1+Math.random()*.06,0,'exhaust')
   if(!heroShift)this.one(up?'shift':'blip',up?.45:.46,.97+Math.random()*.09,0,'exhaust')
   if(!up&&car.blip){
    // rev-matched downshift: a swell on the engine envelope while the physics lifts the RPM
    const p=this.cutGain.gain;p.cancelScheduledValues(t);p.setValueAtTime(p.value,t)
    p.linearRampToValueAtTime(db(car.blip.swellDb??3.5),t+.05);p.linearRampToValueAtTime(1,t+.05+(car.blip.decayMs??160)/1000)
    if(car.blip.burble)this.crackle(car.blip.burbleGain??.3,2+Math.floor(Math.random()*3))
   }
   pulse(up?132:83,46,.165,.34*(car.shift?.thumpGain??1),false,0,'driveline');pulse(2700,220,.16,.43*(car.shift?.clickGain??1),true,0,'driveline')
   this.stem('shift_clunk',(this.cfg.shared?.shiftClunk?.gain??.35)*(this.view==='cockpit'?1:.45),.95+Math.random()*.1,0,'driveline',true)
   // GT-R: flutter on every upshift and every downshift (only the 90 ms overlap gate applies)
   if(T?.flutter?.onShift)this.flutter(Math.max(d?.boost??0,T.flutter.minIntensity??.5)*(up?1:.85),up?'upshift':'downshift')
  }
  if(kind==='cut'){pulse(114,62,.055,.13,false,0,'engine');pulse(2200,190,.055,.26,true,0,'exhaust')}
  if(kind==='pass')this.flyby(data)
  if(kind==='crash'||kind==='total'){
   if(kind==='total')t+=.315
   const v=kind==='total'?1:clamp(data,.14,1)
   pulse(175,29,.28+v*.21,v*.92);pulse(6500,190,.22+.37*v,1.26*v,true)
   for(let i=0;i<4;i++){t+=.041;pulse(2100+Math.random()*1100,345,.17,v*.29,true)}
   if(kind==='total'){
    for(let i=0;i<11;i++){t+=.022;pulse(3000+Math.random()*3000,2220,.16,.082);pulse(8300,2600,.15,.29,true)}
    t+=.39;for(const f of [84,112,166,226])pulse(f,f*.36,3.9,.38)
    pulse(990,54,3.1,1.17,true)
   }
  }
  if(kind==='warn'){
   // dashboard warning chime when the car drops into the mechanical / critical tiers
   const n=data>=5?3:2
   for(let i=0;i<n;i++){pulse(1318,1310,.11,.16,false,0,'ui');pulse(2637,2630,.07,.05,false,0,'ui');t+=.17}
  }
  if(kind==='start'){pulse(73,168,.7,.23,false,0,'engine');pulse(980,110,.48,.47,true,0,'engine')}
  if(kind==='pop'){
   const P=car.pops||{},gain=P.gain??.69,hero=this.stem('pop',gain*data,.91+Math.random()*.24,0,'exhaust')
   if(!hero)this.one('pop',.69*data,.91+Math.random()*.24,0,'exhaust')
   const glue=hero?(P.synthWithStem??.55):1
   pulse(156,43,.159,.61*data*glue,false,0,'exhaust');pulse(6400,237,.18,1.21*data*glue,true,0,'exhaust')
   if(Math.random()<.44){t+=.083;pulse(4200,370,.131,.47*data*glue,true,0,'exhaust')}
   if(P.trail)this.crackle((P.trailGain??.3)*data,(P.trail[0]??1)+Math.floor(Math.random()*((P.trail[1]??3)-(P.trail[0]??1)+1)))
  }
  if(kind==='flutter'){
   // lift-off with boost (physics fires this only above 0.25 boost and 2,900 rpm)
   this.flutter(data,'lift')
  }
 }
 // Snapshot for the debug HUD (cheap; called ~10×/s only while the HUD is open).
 debug(){
  if(!this.live)return null
  const buf=this.dbgBuf??=new Float32Array(1024),levels={}
  const read=m=>{const n=Math.min(buf.length,m.fftSize),b=buf.subarray(0,n);m.getFloatTimeDomainData(b);let s=0,p=0;for(const x of b){s+=x*x;p=Math.max(p,Math.abs(x))}return {rms:Math.sqrt(s/n),peak:p}}
  for(const k of BUSES)levels[k]=read(this.meter[k])
  levels.master=read(this.meterOut)
  const now=this.ac.currentTime
  this.active=this.active.filter(x=>x.until>now)
  const beds=Object.entries(this.beds).filter(([,b])=>b.level>.01).map(([k,b])=>({label:b.file,gain:b.level,src:'bed'}))
  return {state:this.ac.state,view:this.view,layers:this.layerState||[],oneShots:this.active.slice(-8),beds,levels,shaft:this.state.shaft||0,lastFlutter:this.lastFlutter,
   stems:this.manifest?.length||0,hero:Object.keys(this.hero[this.id]||{}).map(k=>k+'×'+this.hero[this.id][k].length)}
 }
}
