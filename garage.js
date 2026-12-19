import {specs} from './power.js?v=10'
const $=id=>document.getElementById(id),make=()=>[0,0,0,0,1,0,0]
export const defaults={density:1,automatic:false,quality:1,metric:false,counter:false,car:0,tod:0,weather:0}
export function read(key,def){
 try{return JSON.parse(localStorage.getItem('redline6-'+key))??def}catch{return def}
}
export function store(key,data){try{localStorage.setItem('redline6-'+key,JSON.stringify(data))}catch{}}
export const book=read('records',{best:Array.from({length:specs.length+1},make),runs:[]})
// v6 stored the overall record immediately after its original three cars.
while(book.best.length<=specs.length)book.best.splice(-1,0,make())
// Phase 2 traffic scoring (25 / 75 / 150 base points) is not comparable with
// the old 100 / 250 / 500 table, so old high scores and best runs move to
// book.legacy (shown as "classic scoring") and the score and combo columns
// restart. Speed, passes, streak, distance and time records carry over.
if(book.scoring!==2){
 if(book.best.some(a=>a[0]>0)||book.runs.length)book.legacy={best:book.best.map(a=>a[0]),runs:book.runs}
 for(const a of book.best){a[0]=0;a[4]=1}
 book.runs=[];book.scoring=2;store('records',book)
}
export const fmt=n=>Math.floor(n).toLocaleString('en-US')
export function log(d,end=false){
 const stats=d.stats
 for(let slot of [specs.length,d.id])for(let i in stats)book.best[slot][i]=Math.max(stats[i],book.best[slot][i])
 if(end&&!d.logged&&d.meters>3){
  book.runs.push({car:d.id,stats,route:d.route});d.logged=true
  book.runs.sort((a,b)=>b.stats[0]-a.stats[0]);book.runs.length=Math.min(8,book.runs.length)
 }
 store('records',book)
}
export const speed=(v,s)=>Math.round(v*(s.metric?3.6:2.236936))+(s.metric?' KM/H':' MPH')
function time(t){return Math.floor(t/60)+'m '+Math.floor(t%60)+'s'}
export function recordScreen(s,compare){
 const col=['Metric',...specs.map(p=>p.label)],rows=[]
 if(compare){
  $('boardTitle').textContent='COMPARE'
  ;['Power','Torque','0 – 100 km/h','Target speed','Redline','Drive','Gears'].forEach((n,i)=>rows.push([n,...specs.map((p,j)=>[p.hp+' hp',p.nm+' Nm',p.sprint+' s',speed(p.top/3.6,s),fmt(p.limit),p.drive,p.ratio.length][i])]))
 }else{
  $('boardTitle').textContent='PERSONAL BESTS';col.push('Overall')
  const format=[fmt,v=>speed(v,s),fmt,fmt,n=>n+'×',v=>(v/(s.metric?1000:1609.344)).toFixed(2)+(s.metric?' km':' mi'),time]
  ;['High score','Top speed','Passes','Clean streak','Combo','Distance','Drive time'].forEach((name,i)=>rows.push([name,...book.best.map(a=>format[i](a[i]))]))
 }
 function table(head,values){
  return '<table><thead><tr>'+head.map(n=>'<th>'+n+'</th>').join('')+'</tr></thead><tbody>'+values.map(row=>'<tr>'+row.map((n,i)=>'<td class="'+(i===s.car+1&&head===col?'win':'')+'">'+n+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 }
 $('table').innerHTML=table(col,rows)+(compare?'<p>Simulated performance targets. The GT-R is a custom 840 hp build. The new builds use factory power ratings. The M5 and GT retain simulated speed limiters.</p>':'<h3>BEST RUNS</h3>'+(book.runs.length?table(['Rank','Car','Route','Passed','Score'],book.runs.map((r,i)=>[i+1,specs[r.car].label,['Alpine Pass','Bay City','Free Roam'][r.route],fmt(r.stats[2]),fmt(r.stats[0])])):'<p>Complete a drive to set your first record.</p>')+'<p>Saved in this browser on this device.</p>')
 $('board').showModal()
}
export function garage(s,stop){
 const stage=$('stage'),hero=$('hero'),pics=[],menuEl=$('menu')
 let angle=4,active=false,last,cur=0,studio,live=false,want3D=!/[?&]photos=1(&|$)/.test(location.search),idleAt=0,motorD=null,loopOn=false,drawn=0
 const toggle=$('orbit'),still=matchMedia('(prefers-reduced-motion: reduce)')
 const label=()=>{toggle.textContent=want3D?(live?'Live 3D':'Loading 3D…'):'Photos';toggle.setAttribute('aria-pressed',String(want3D))}
 function flat(){live=false;stage.classList.remove('live');menuEl.classList.remove('live');label()}
 // The live showroom is the default; the button switches to the studio photographs and back.
 // Start the live showroom only once the page has loaded, so the menu (with its photo) appears first.
 const loaded=new Promise(r=>document.readyState==='complete'?r():addEventListener('load',()=>setTimeout(r,150),{once:true}))
 async function go3D(){
  const selected=s.car;label()
  await loaded
  try{
   const {Studio}=await import('./studio.js?v=12')
   studio??=new Studio(stage,menuEl)
   await studio.select(selected)
   if(s.car!==selected||!want3D)return
   live=true;stage.classList.add('live');menuEl.classList.add('live');label();studio.draw(angle);startLoop()
  }catch(e){console.warn('Menu 3D unavailable',e);want3D=false;flat();toggle.textContent='3D unavailable'}
 }
 // ~30 fps while the menu is on screen; idle for two and a half seconds and the car turns slowly.
 function startLoop(){
  if(loopOn)return;loopOn=true;let prev=performance.now()
  const step=now=>{
   if(!live){loopOn=false;return}
   const dt=Math.min(.1,(now-prev)/1000);prev=now
   const shown=document.body.classList.contains('home')&&!document.querySelector('dialog[open]')
   if(shown){
    if(!active&&!still.matches&&now-idleAt>2500)angle+=dt*.5
    if(now-drawn>31){drawn=now;studio.draw(angle,motorD);stage.setAttribute('aria-valuenow',Math.round(((angle%24)+24)%24*15))}
   }
   requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
 }
 toggle.onclick=()=>{want3D=!want3D;if(want3D)go3D();else{flat();show()}}
 function show(){
  let index=(Math.round(angle)%24+24)%24
  const url=specs[s.car].key+'/a'+index+'.webp?v=10'
  stage.setAttribute('aria-valuenow',index*15)
  if(live)return
  if(hero.getAttribute('src')!==url)hero.src=$('reflection').src=url
 }
 function pick(i){
  stop();s.car=i;angle=4;cur=i;store('settings',s)
  if(want3D){if(live&&studio?.assets.has(i))studio.select(i);else{flat();go3D()}}
  const p=specs[i]
  $('make').innerHTML='<i></i>'+p.badge
  $('vehicle').innerHTML=p.title+' <em>'+p.series+'</em>'
  $('menu').className=p.key+(live?' live':'')
  $('specs').innerHTML='<span>'+p.tag+'</span><span>'+p.tune+'</span>'
  $('figures').innerHTML=[[p.hp,'HP'],[p.nm,'NM'],[p.sprint+'s','0–100 KM/H'],[Math.round(p.top*(s.metric?1:.621371)),s.metric?'KM/H':'MPH']].map(a=>'<div><b>'+a[0]+'</b><span>'+a[1]+'</span></div>').join('')
  document.querySelector('.garage .overline span').textContent=String(i+1).padStart(2,'0')+' / '+String(specs.length).padStart(2,'0')
  for(let [j,b] of [...$('choose').children].entries())b.setAttribute('aria-pressed',i===j)
  if($('choose').scrollWidth>$('choose').clientWidth)$('choose').children[i].scrollIntoView({block:'nearest',inline:'center'})
  $('recordTag').innerHTML='PERSONAL BEST <b>'+fmt(book.best[i][0])+' PTS</b>'
  hero.alt=p.badge+' '+p.label;show()
  stage.animate([{opacity:.3,translate:'25px'},{opacity:1,translate:'0'}],{duration:420,easing:'ease-out'})
  if(!pics[i]){
   const list=pics[i]=[]
   function load(j){
    if(j>=24)return
    const el=new Image();list.push(el);el.fetchPriority='low';el.onload=el.onerror=()=>load(j+1);el.src=p.key+'/a'+j+'.webp?v=10'
   }
   load(0)
  }
 }
 for(let [i,p] of specs.entries()){
  const btn=document.createElement('button');btn.innerHTML='<img src="'+p.key+'/a4.webp?v=10" alt=""><span>'+(p.short||p.label)+'</span>'
  btn.title=p.badge+' '+p.label;btn.setAttribute('aria-label',p.label);btn.onclick=()=>pick(i);$('choose').appendChild(btn)
 }
 const effects=$('vapour').getContext('2d')
 pick.motor=d=>{
  const c=effects;c.clearRect(0,0,912,510)
  const el=live?$('studioBg'):hero
  hero.style.translate='';if($('studioBg'))$('studioBg').style.translate=''
  motorD=d||null
  if(!d)return
  const t=d.time,r=d.rpm/d.spec.limit
  el.style.translate='0 '+((.32+r*.41+d.ignition*1.47)*Math.sin(2*Math.PI*t*15.1)).toFixed(3)+'px'
  const k=(live?angle:Math.round(angle))*Math.PI/12,vis=-Math.cos(k)
  if(vis<.34)return
  const scale=live?168:151,arm=d.spec.length*.5,cam=live?9.3:9.6
  for(let side of [-1,1]){
   const lateral=side*d.spec.look.vapour,dist=arm*vis+lateral*Math.sin(k)
   const f=scale*cam/(cam-dist),x=456-(arm*Math.sin(k)-lateral*vis)*f
   const y=255+f*((d.id===1?.08:.42)+dist*.214)
   for(let j=0;j<10;j++){
    const a=(t*(.74+1.1*r)+j*.1)%1,xx=x-a*(Math.sin(k)*83+14*Math.sin(j*4)),yy=y+a*(9-38*a)+Math.sin(j)*a*15
    const radius=5+39*a
    const g=c.createRadialGradient(xx,yy,0,xx,yy,radius)
    g.addColorStop(0,'rgba(210,222,235,'+(.12*(1-a)*(.38+r+d.ignition))+')');g.addColorStop(1,'#cfe0ff00')
    c.fillStyle=g;c.fillRect(xx-radius,yy-radius,radius*2,radius*2)
   }
   if(d.flash&&d.spec.pops&&!live){
    c.save();c.translate(x,y);c.rotate(Math.sin(k)*1.16);c.globalCompositeOperation='lighter'
    const len=(d.id===1?69:23)*Math.min(1,d.flash*13)*d.burst
    let g=c.createRadialGradient(0,0,0,0,0,len);g.addColorStop(0,'#ff8d46cc');g.addColorStop(1,'#ff520000')
    c.fillStyle=g;c.fillRect(-len,-len,2*len,2*len)
    g=c.createLinearGradient(0,0,0,len);g.addColorStop(0,'#4e7bff');g.addColorStop(.3,'white');g.addColorStop(.57,'#ffae21');g.addColorStop(1,'#ff6a0300')
    c.fillStyle=g;c.beginPath();c.moveTo(-8,0);c.lineTo(8,0);c.lineTo(0,len);c.fill();c.restore()
   }
  }
 }
 stage.onpointerdown=e=>{last=e.clientX;active=true;idleAt=performance.now();stage.setPointerCapture(e.pointerId)}
 stage.onpointermove=e=>{if(!active)return;angle+=(e.clientX-last)*30/stage.clientWidth;last=e.clientX;idleAt=performance.now();show()}
 stage.onpointerup=stage.onlostpointercapture=()=>{active=false;idleAt=performance.now()}
 stage.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.stopPropagation();e.preventDefault();angle+=e.key==='ArrowLeft'?-1:1;idleAt=performance.now();show()}}
 $('records').onclick=()=>recordScreen(s,false);$('compare').onclick=()=>recordScreen(s,true);$('leave').onclick=()=>$('board').close()
 pick(s.car);label();return pick
}
