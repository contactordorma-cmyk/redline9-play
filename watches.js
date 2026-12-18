// Canvas artwork for the original watch designs (no real brands or logos).
export function drawWatch(c,w,x,y,r,time=new Date(),strap=true){
 c.save();c.translate(x,y)
 const metal=w.metal,dial=w.dial
 if(strap){
  c.fillStyle=w.shape==='tonneau'?'#1b1b1d':metal
  for(const s of [-1,1]){c.beginPath();c.roundRect(-r*.55,s>0?r*.75:-r*2.1,r*1.1,r*1.35,r*.18);c.fill()
   c.strokeStyle='#0004';c.lineWidth=r*.04;for(let i=1;i<4;i++){c.beginPath();const yy=(s>0?r*.75:-r*2.1)+i*r*.34;c.moveTo(-r*.55,yy);c.lineTo(r*.55,yy);c.stroke()}}
 }
 const shape=()=>{
  c.beginPath()
  if(w.shape==='octagon'){for(let i=0;i<8;i++){const a=Math.PI/8+i*Math.PI/4;c.lineTo(Math.cos(a)*r*1.06,Math.sin(a)*r*1.06)}c.closePath()}
  else if(w.shape==='porthole')c.roundRect(-r,-r*.95,r*2,r*1.9,r*.55)
  else if(w.shape==='tonneau'){c.moveTo(-r*.85,-r*1.1);c.quadraticCurveTo(0,-r*1.25,r*.85,-r*1.1);c.quadraticCurveTo(r*1.05,0,r*.85,r*1.1);c.quadraticCurveTo(0,r*1.25,-r*.85,r*1.1);c.quadraticCurveTo(-r*1.05,0,-r*.85,-r*1.1)}
  else c.arc(0,0,r,0,Math.PI*2)
 }
 // case
 const g=c.createLinearGradient(-r,-r,r,r);g.addColorStop(0,'#fff');g.addColorStop(.25,metal);g.addColorStop(.7,metal);g.addColorStop(1,'#333')
 c.fillStyle=g;shape();c.fill()
 // bezel
 c.save();c.scale(.86,.86)
 if(w.bezel==='diver'||w.bezel==='twotone'){
  c.fillStyle=w.bezel==='twotone'?w.accent:w.accent||'#111';c.beginPath();c.arc(0,0,r,Math.PI,0);c.fill()
  c.fillStyle=w.bezel==='twotone'?w.accent2:w.accent||'#111';c.beginPath();c.arc(0,0,r,0,Math.PI);c.fill()
  c.fillStyle='#ddd';for(let i=0;i<12;i++){c.save();c.rotate(i*Math.PI/6);c.fillRect(-r*.02,-r*.98,r*.04,r*.12);c.restore()}
 }else if(w.bezel==='fluted'){
  for(let i=0;i<48;i++){c.save();c.rotate(i*Math.PI/24);c.fillStyle=i%2?'#00000030':'#ffffff60';c.fillRect(-r*.04,-r,r*.08,r*.16);c.restore()}
 }else if(w.bezel==='gems'){
  const hue=['#ff2a3d','#ff8a1a','#ffe23a','#4cff6a','#2ad5ff','#3a5bff','#b13aff']
  for(let i=0;i<28;i++){c.save();c.rotate(i*Math.PI/14);c.fillStyle=hue[i%7];c.beginPath();c.arc(0,-r*.9,r*.085,0,Math.PI*2);c.fill();c.restore()}
 }else if(w.bezel==='octagon'){
  c.fillStyle='#ffffffa0';for(let i=0;i<8;i++){const a=Math.PI/8+i*Math.PI/4;c.beginPath();c.arc(Math.cos(a)*r*.92,Math.sin(a)*r*.92,r*.05,0,Math.PI*2);c.fill()}
 }
 c.restore()
 // dial
 c.save();c.scale(.72,.72);shape();c.clip()
 if(w.bezel==='skeleton'){
  c.fillStyle='#0c0c0e';c.fill()
  c.strokeStyle='#9a8a6a';c.lineWidth=r*.04
  for(let i=0;i<5;i++){c.beginPath();c.arc(Math.cos(i*1.3)*r*.35,Math.sin(i*1.7)*r*.4,r*(.2+.06*i),0,Math.PI*2);c.stroke()}
  c.strokeStyle=w.accent;c.lineWidth=r*.07;c.beginPath();c.moveTo(-r,0);c.lineTo(r,0);c.moveTo(0,-r*1.2);c.lineTo(0,r*1.2);c.stroke()
 }else{
  const d=c.createRadialGradient(-r*.3,-r*.3,r*.1,0,0,r*1.2);d.addColorStop(0,lighten(dial));d.addColorStop(1,dial)
  c.fillStyle=d;c.fillRect(-r*1.3,-r*1.3,r*2.6,r*2.6)
  if(w.bezel==='octagon'){c.strokeStyle='#ffffff18';c.lineWidth=1;for(let i=-10;i<=10;i++){c.beginPath();c.moveTo(i*r*.12,-r*1.3);c.lineTo(i*r*.12,r*1.3);c.moveTo(-r*1.3,i*r*.12);c.lineTo(r*1.3,i*r*.12);c.stroke()}}
  if(w.bezel==='porthole'){c.strokeStyle='#00000040';c.lineWidth=r*.03;for(let i=-10;i<=10;i++){c.beginPath();c.moveTo(-r*1.3,i*r*.11);c.lineTo(r*1.3,i*r*.11);c.stroke()}}
  if(w.bezel==='gems'){c.fillStyle='#d9c27a';c.beginPath();c.arc(0,r*.45,r*.28,0,Math.PI*2);c.fill();c.strokeStyle='#0a0a14';c.lineWidth=r*.04;for(let i=0;i<6;i++){c.beginPath();c.moveTo(0,r*.45);c.lineTo(Math.cos(i)*r*.28,r*.45+Math.sin(i)*r*.28);c.stroke()}}
  c.fillStyle=w.hands
  for(let i=0;i<12;i++){c.save();c.rotate(i*Math.PI/6);c.fillRect(-r*.035,-r*.92,r*.07,i%3?r*.12:r*.2);c.restore()}
 }
 c.restore()
 // hands
 const h=time.getHours()%12,m=time.getMinutes(),s=time.getSeconds()+time.getMilliseconds()/1000
 const hand=(a,len,wid,col)=>{c.save();c.rotate(a);c.fillStyle=col;c.beginPath();c.roundRect(-wid/2,-len,wid,len*1.15,wid/2);c.fill();c.restore()}
 hand((h+m/60)*Math.PI/6,r*.42,r*.08,w.hands);hand((m+s/60)*Math.PI/30,r*.6,r*.055,w.hands);hand(s*Math.PI/30,r*.64,r*.02,w.accent&&w.bezel!=='diver'?w.accent:'#e33')
 c.fillStyle=metal;c.beginPath();c.arc(0,0,r*.05,0,Math.PI*2);c.fill()
 // crystal glint
 c.globalAlpha=.18;c.fillStyle='#fff';c.beginPath();c.ellipse(-r*.25,-r*.35,r*.35,r*.12,-.6,0,Math.PI*2);c.fill()
 c.restore()
}
function lighten(hex){
 if(!/^#[0-9a-f]{6}/i.test(hex))return hex
 const n=parseInt(hex.slice(1,7),16),f=v=>Math.min(255,Math.round(v+(255-v)*.22))
 return '#'+[n>>16,n>>8&255,n&255].map(f).map(v=>v.toString(16).padStart(2,'0')).join('')
}
