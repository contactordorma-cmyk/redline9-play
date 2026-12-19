// Redline Nine - vinyl / livery system.
//  - DECALS: original vector artwork (Canvas 2D paths only), grouped by category with prices.
//  - renderLivery(): layers -> one atlas canvas holding three planar views of the car
//    (LEFT side, RIGHT side, TOP) that the body shader projects by car-space position/normal.
//  - applyLivery()/updateLivery(): one shader hook per paint material (prefix `lv`), driven
//    entirely by uniforms + one texture, so editing a design never recompiles anything.
//  - mountLiveryEditor(): the in-garage 2D vinyl editor (styles in livery.css, scoped to .lv-editor).
import * as T from './lib/three.module.min.js'
import {addHook} from './paint.js?v=2'

const TAU=Math.PI*2,DEG=Math.PI/180
const clamp=(v,a,b)=>v<a?a:v>b?b:v
const uid=()=>'L'+Math.random().toString(36).slice(2,9)
const clone=o=>JSON.parse(JSON.stringify(o))
function rng(seed){let s=seed|0;return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function rgb(c){
 c=String(c||'#ffffff').trim()
 if(c[0]==='#'){if(c.length===4)c='#'+c[1]+c[1]+c[2]+c[2]+c[3]+c[3];const n=parseInt(c.slice(1,7),16);return[n>>16&255,n>>8&255,n&255]}
 return[255,255,255]
}
const hex=a=>'#'+a.map(v=>clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join('')
const mixc=(a,b,t)=>{const x=rgb(a),y=rgb(b);return hex(x.map((v,i)=>v+(y[i]-v)*t))}
const shade=(c,k)=>k<0?mixc(c,'#000000',-k):mixc(c,'#ffffff',k)
const alpha=(c,a)=>{const[r,g,b]=rgb(c);return`rgba(${r},${g},${b},${a})`}

// ---------------------------------------------------------------- fonts
export const FONTS={Race:"Race,'Barlow Condensed',Impact,sans-serif",Digits:"Digits,'Barlow Condensed',sans-serif",Sans:"Barlow,'Barlow Condensed',system-ui,sans-serif"}
let fontsReady=typeof document==='undefined'
const fontWaiters=new Set()
const fontsLoaded=typeof document==='undefined'?Promise.resolve():Promise.all(['Race','Digits','Barlow'].map(f=>document.fonts.load(`700 64px ${f}`).catch(()=>{})))
 .then(()=>{fontsReady=true;spriteCache.clear();measureCache.clear();for(const f of fontWaiters)f();fontWaiters.clear()})
// Called again once the game fonts finish loading (lettering re-measured and redrawn).
function whenFonts(fn){if(!fontsReady)fontWaiters.add(fn)}

// ---------------------------------------------------------------- drawing helpers
function poly(g,pts,w,h){g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x*w,y*h):g.moveTo(x*w,y*h));g.closePath()}
function starPath(g,cx,cy,n,r1,r2,rot=-Math.PI/2){for(let i=0;i<n*2;i++){const r=i%2?r2:r1,a=rot+i*Math.PI/n;i?g.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r):g.moveTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r)}g.closePath()}
function hexPath(g,cx,cy,r,rot=0){for(let i=0;i<6;i++){const a=rot+i*TAU/6;i?g.lineTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r):g.moveTo(cx+Math.cos(a)*r,cy+Math.sin(a)*r)}g.closePath()}
function rrect(g,x,y,w,h,r){g.beginPath();g.roundRect(x,y,w,h,r)}
function blob(g,cx,cy,rx,ry,R,n=14,j=.35){ // smooth irregular closed blob
 const p=[];for(let i=0;i<n;i++){const a=i/n*TAU,k=1-j/2+R()*j;p.push([cx+Math.cos(a)*rx*k,cy+Math.sin(a)*ry*k])}
 g.moveTo((p[0][0]+p[n-1][0])/2,(p[0][1]+p[n-1][1])/2)
 for(let i=0;i<n;i++){const a=p[i],b=p[(i+1)%n];g.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2)}
 g.closePath()
}
// One flame tongue from a rounded head on the left to a sharp tip on the right.
function tongue(g,w,h,o){
 const N=40,up=[],dn=[]
 for(let i=0;i<=N;i++){
  const t=i/N,x=(o.x+t*o.len)*w
  const yc=(o.y+o.amp*Math.sin((o.f||1.6)*t*Math.PI+(o.ph||0))*Math.pow(t,.7)-(o.lift||0)*t*t)*h
  const hw=o.bw*h*Math.sqrt(Math.min(1,t/.06))*Math.pow(1-t,o.k||.9)*(1+.45*Math.sin(Math.min(1,t*1.6)*Math.PI))
  up.push([x,yc-hw]);dn.push([x,yc+hw])
 }
 g.moveTo(up[0][0],up[0][1]);for(const p of up)g.lineTo(p[0],p[1]);for(let i=dn.length-1;i>=0;i--)g.lineTo(dn[i][0],dn[i][1]);g.closePath()
}
const HOTROD=[{x:.02,y:.5,len:.98,bw:.2,amp:.1,f:1.5,ph:0,lift:.04},{x:.05,y:.3,len:.74,bw:.13,amp:.09,f:1.8,ph:2.2,lift:.08},{x:.04,y:.7,len:.82,bw:.13,amp:.1,f:1.7,ph:4,lift:-.1},
 {x:.08,y:.17,len:.5,bw:.08,amp:.07,f:2,ph:1,lift:.06},{x:.07,y:.84,len:.58,bw:.08,amp:.06,f:2.2,ph:3.2,lift:-.06},{x:0,y:.5,len:.34,bw:.32,amp:.02,f:1,ph:0,k:1.4}]
function flamePath(g,w,h,set,sx=1){g.beginPath();for(const o of set)tongue(g,w,h,{...o,bw:o.bw*sx})}

// Fit a string into a box (contain, or fill when stretch). Draws centred on the glyph bounds.
const measureCache=new Map()
let mctx=null
function measure(s,font,weight,italic){
 const k=s+'|'+font+'|'+weight+'|'+italic
 let m=measureCache.get(k);if(m)return m
 mctx??=document.createElement('canvas').getContext('2d')
 mctx.font=`${italic?'italic ':''}${weight||700} 100px ${FONTS[font]||FONTS.Race}`
 const t=mctx.measureText(s||' ')
 const l=t.actualBoundingBoxLeft||0,r=t.actualBoundingBoxRight||t.width,a=t.actualBoundingBoxAscent||72,d=t.actualBoundingBoxDescent||0
 m={l,r,a,d,w:Math.max(1,l+r),h:Math.max(1,a+d)}
 if(measureCache.size>400)measureCache.clear()
 measureCache.set(k,m);return m
}
function fitText(g,s,x,y,w,h,{font='Race',weight=800,italic=false,fill='#fff',stroke=null,lw=0,stretch=false,align='c'}={}){
 if(!s)return
 const m=measure(s,font,weight,italic)
 let kx=w/m.w,ky=h/m.h
 if(!stretch)kx=ky=Math.min(kx,ky)
 g.save()
 const cx=align==='l'?x+m.w*kx/2:align==='r'?x+w-m.w*kx/2:x+w/2
 g.translate(cx,y+h/2);g.scale(kx,ky)
 g.font=`${italic?'italic ':''}${weight} 100px ${FONTS[font]||FONTS.Race}`;g.textBaseline='alphabetic';g.textAlign='left'
 const ox=(m.l-m.r)/2,oy=(m.a-m.d)/2
 if(stroke&&lw>0){g.lineJoin='round';g.miterLimit=2;g.lineWidth=lw/Math.min(kx,ky);g.strokeStyle=stroke;g.strokeText(s,ox,oy)}
 if(fill){g.fillStyle=fill;g.fillText(s,ox,oy)}
 g.restore()
}

// ---------------------------------------------------------------- decal library
// draw(ctx, w, h, color, color2, opts) paints inside the box (0,0)-(w,h). `aspect` = natural w/h.
// `text:true` marks lettering: mirrored copies keep it readable instead of reversing it.
export const DECALS=[]
function lib(category,price,c,list){for(const d of list){const o={category,price,aspect:1,c,...d};if(category==='Patterns'){const f=o.draw;o.draw=(g,w,h,...r)=>{g.save();g.beginPath();g.rect(0,0,w,h);g.clip();f(g,w,h,...r);g.restore()}}DECALS.push(o)}}
const W='#f4f4f4',RED='#ff2a2a',BLK='#111216'

lib('Shapes',75,[W,RED],[
 {id:'disc',name:'Disc',draw(g,w,h,a){g.fillStyle=a;g.beginPath();g.ellipse(w/2,h/2,w/2,h/2,0,0,TAU);g.fill()}},
 {id:'ring',name:'Ring',draw(g,w,h,a){g.fillStyle=a;g.beginPath();g.ellipse(w/2,h/2,w/2,h/2,0,0,TAU);g.ellipse(w/2,h/2,w*.36,h*.36,0,0,TAU);g.fill('evenodd')}},
 {id:'star',name:'Star',price:80,aspect:1.05,draw(g,w,h,a){g.fillStyle=a;g.beginPath();starPath(g,w/2,h*.54,5,h*.53,h*.21);g.fill()}},
 {id:'star-badge',name:'Star Badge',price:90,draw(g,w,h,a,b){g.fillStyle=b;g.beginPath();g.ellipse(w/2,h/2,w/2,h/2,0,0,TAU);g.fill();g.fillStyle=a;g.beginPath();starPath(g,w/2,h*.53,5,h*.38,h*.15);g.fill()}},
 {id:'delta',name:'Delta',aspect:1.155,draw(g,w,h,a){g.fillStyle=a;poly(g,[[.5,0],[1,1],[0,1]],w,h);g.fill()}},
 {id:'hex',name:'Hexagon',aspect:1.155,draw(g,w,h,a,b){g.fillStyle=a;poly(g,[[.25,0],[.75,0],[1,.5],[.75,1],[.25,1],[0,.5]],w,h);g.fill();g.strokeStyle=b;g.lineWidth=h*.05;poly(g,[[.3,.12],[.7,.12],[.89,.5],[.7,.88],[.3,.88],[.11,.5]],w,h);g.stroke()}},
 {id:'diamond',name:'Diamond',aspect:.72,draw(g,w,h,a,b){g.fillStyle=a;poly(g,[[.5,0],[1,.5],[.5,1],[0,.5]],w,h);g.fill();g.fillStyle=b;poly(g,[[.5,.24],[.76,.5],[.5,.76],[.24,.5]],w,h);g.fill()}},
 {id:'chevron',name:'Chevron',aspect:.8,draw(g,w,h,a){g.fillStyle=a;poly(g,[[0,0],[.46,0],[1,.5],[.46,1],[0,1],[.54,.5]],w,h);g.fill()}},
 {id:'bolt',name:'Bolt',price:85,aspect:.56,draw(g,w,h,a){g.fillStyle=a;poly(g,[[.64,0],[.06,.58],[.45,.58],[.28,1],[.95,.38],[.55,.38],[.82,0]],w,h);g.fill()}},
 {id:'crest',name:'Crest',price:95,aspect:.82,draw(g,w,h,a,b){
  const s=()=>{g.beginPath();g.moveTo(0,0);g.lineTo(w,0);g.lineTo(w,h*.5);g.bezierCurveTo(w,h*.78,w*.7,h*.9,w/2,h);g.bezierCurveTo(w*.3,h*.9,0,h*.78,0,h*.5);g.closePath()}
  g.fillStyle=a;s();g.fill();g.save();s();g.clip();g.fillStyle=b;g.fillRect(w*.38,0,w*.24,h);g.restore()}},
 {id:'arrow',name:'Arrow',aspect:3,draw(g,w,h,a){g.fillStyle=a;poly(g,[[0,.36],[.7,.36],[.7,0],[1,.5],[.7,1],[.7,.64],[0,.64]],w,h);g.fill()}},
 {id:'panel',name:'Panel',aspect:2.4,draw(g,w,h,a){g.fillStyle=a;rrect(g,0,0,w,h,h*.16);g.fill()}},
 {id:'slant',name:'Slant Panel',aspect:3.2,draw(g,w,h,a){g.fillStyle=a;poly(g,[[.14,0],[1,0],[.86,1],[0,1]],w,h);g.fill()}}
])

lib('Stripes',110,[W,RED],[
 {id:'lemans',name:'Le Mans Twin',price:140,aspect:4,draw(g,w,h,a,b){g.fillStyle=a;g.fillRect(0,0,w,h*.38);g.fillRect(0,h*.62,w,h*.38);g.fillStyle=b;g.fillRect(0,h*.425,w,h*.04);g.fillRect(0,h*.535,w,h*.04)}},
 {id:'center-stripe',name:'Centre Stripe',price:120,aspect:6,draw(g,w,h,a,b){g.fillStyle=a;g.fillRect(0,h*.2,w,h*.6);g.fillStyle=b;g.fillRect(0,0,w,h*.09);g.fillRect(0,h*.91,w,h*.09)}},
 {id:'pinstripe',name:'Pinstripe',price:100,aspect:16,draw(g,w,h,a,b){g.fillStyle=a;g.fillRect(0,0,w,h*.3);g.fillStyle=b;g.fillRect(0,h*.62,w,h*.3)}},
 {id:'taper',name:'Speed Taper',price:125,aspect:8,draw(g,w,h,a,b){g.fillStyle=a;poly(g,[[0,0],[1,.6],[1,.66],[0,.64]],w,h);g.fill();g.fillStyle=b;poly(g,[[0,.78],[.78,.92],[.78,.94],[0,1]],w,h);g.fill()}},
 {id:'hockey',name:'Hockey Stick',price:130,aspect:3.6,draw(g,w,h,a,b){g.fillStyle=a;poly(g,[[.02,0],[.1,0],[.2,.6],[1,.6],[1,.84],[.15,.84]],w,h);g.fill();g.fillStyle=b;poly(g,[[.16,.9],[1,.9],[1,.98],[.17,.98]],w,h);g.fill()}},
 {id:'slash3',name:'Triple Slash',price:110,aspect:1.6,draw(g,w,h,a,b){for(let i=0;i<3;i++){const x=i*.27;g.fillStyle=i===1?b:a;poly(g,[[x+.26,0],[x+.44,0],[x+.18,1],[x,1]],w,h);g.fill()}}},
 {id:'fade-bars',name:'Fade Bars',price:120,aspect:4,draw(g,w,h,a){g.fillStyle=a;let x=0,bw=.11;while(x<1&&bw>.004){poly(g,[[x+.06,0],[x+.06+bw,0],[x+bw,1],[x,1]],w,h);g.fill();x+=bw+.035*(bw/.11+.3);bw*=.74}}},
 {id:'rally',name:'Rally Band',price:115,aspect:7,draw(g,w,h,a,b){g.fillStyle=a;g.fillRect(0,h*.28,w,h*.44);g.fillStyle=b;g.fillRect(0,h*.06,w,h*.1);g.fillRect(0,h*.84,w,h*.1)}},
 {id:'swoosh',name:'Swoosh',price:140,aspect:4,draw(g,w,h,a,b){
  g.fillStyle=a;g.beginPath();g.moveTo(0,h*.95);g.bezierCurveTo(w*.35,h*.5,w*.7,h*.15,w,0);g.lineTo(w,h*.2);g.bezierCurveTo(w*.7,h*.42,w*.36,h*.72,0,h);g.closePath();g.fill()
  g.fillStyle=b;g.beginPath();g.moveTo(w*.1,h);g.bezierCurveTo(w*.42,h*.8,w*.72,h*.5,w,h*.32);g.lineTo(w,h*.38);g.bezierCurveTo(w*.72,h*.58,w*.45,h*.86,w*.18,h);g.closePath();g.fill()}},
 {id:'tri-band',name:'Tri-Band',price:130,aspect:8,draw(g,w,h,a,b){g.fillStyle=a;g.fillRect(0,0,w,h*.3);g.fillStyle=b;g.fillRect(0,h*.35,w,h*.3);g.fillStyle=shade(a,-.35);g.fillRect(0,h*.7,w,h*.3)}},
 {id:'kick',name:'Kick Stripe',price:135,aspect:5,draw(g,w,h,a,b){g.fillStyle=a;poly(g,[[0,.55],[.62,.55],[.8,0],[1,0],[.76,.8],[0,.8]],w,h);g.fill();g.fillStyle=b;poly(g,[[0,.88],[.73,.88],[.7,.96],[0,.96]],w,h);g.fill()}}
])

lib('Flames',170,['#ffb000','#d0120f'],[
 {id:'flames',name:'Hot Rod Flames',price:180,aspect:3.2,draw(g,w,h,a,b){
  g.lineJoin='round';flamePath(g,w,h,HOTROD);g.strokeStyle=b;g.lineWidth=h*.07;g.stroke()
  const gr=g.createLinearGradient(0,0,w,0);gr.addColorStop(0,shade(a,.55));gr.addColorStop(.35,a);gr.addColorStop(1,mixc(a,b,.55));g.fillStyle=gr;g.fill()}},
 {id:'flames-ghost',name:'Ghost Flames',price:190,aspect:3.2,c:['#e8ecf2','#e8ecf2'],draw(g,w,h,a){
  g.lineJoin='round';flamePath(g,w,h,HOTROD);g.strokeStyle=a;g.lineWidth=h*.05;g.stroke()
  g.globalCompositeOperation='destination-out';g.fill();g.globalCompositeOperation='source-over';g.fillStyle=alpha(a,.16);g.fill()}},
 {id:'flames-duo',name:'Inferno',price:200,aspect:3.2,c:['#ff5a00','#ffd23a'],draw(g,w,h,a,b){
  flamePath(g,w,h,HOTROD);g.fillStyle=a;g.fill()
  flamePath(g,w,h,HOTROD.map(o=>({...o,len:o.len*.7,x:o.x+.03})),.45);g.fillStyle=b;g.fill()}},
 {id:'flame-lick',name:'Single Lick',price:150,aspect:4.5,draw(g,w,h,a,b){
  g.beginPath();tongue(g,w,h,{x:0,y:.55,len:1,bw:.36,amp:.14,f:1.4,lift:.08});g.fillStyle=a;g.fill()
  g.beginPath();tongue(g,w,h,{x:.04,y:.57,len:.62,bw:.14,amp:.12,f:1.6,lift:.06});g.fillStyle=b;g.fill()}},
 {id:'fireball',name:'Fireball',price:175,aspect:1.8,draw(g,w,h,a,b){
  const R=rng(7);g.beginPath();for(let i=0;i<7;i++){const y=.5+(i-3)*.1+(R()-.5)*.04;tongue(g,w,h,{x:.12+R()*.05,y,len:.55+R()*.33,bw:.12-.012*Math.abs(i-3),amp:.05,f:1.5+R(),ph:R()*6,lift:(y-.5)*-.2})}
  g.ellipse(w*.24,h*.5,h*.36,h*.36,0,0,TAU);g.fillStyle=a;g.fill()
  g.beginPath();g.ellipse(w*.24,h*.5,h*.21,h*.21,0,0,TAU);g.fillStyle=b;g.fill()}},
 {id:'flames-blade',name:'Blade Flames',price:185,aspect:3.4,draw(g,w,h,a,b){
  const s=[[0,.5],[.2,.22],[.28,.32],[.52,.02],[.5,.26],[.8,.12],[.62,.38],[1,.44],[.66,.52],[.92,.74],[.58,.64],[.66,.96],[.36,.7],[.26,.84],[.18,.66]]
  g.lineJoin='miter';poly(g,s,w,h);g.strokeStyle=b;g.lineWidth=h*.06;g.stroke();g.fillStyle=a;g.fill()}}
])

lib('Racing',120,[W,BLK],[
 {id:'checker-flag',name:'Chequered Flag',price:130,aspect:1.45,draw(g,w,h,a,b){
  const cx=7,cy=5,P=(u,v)=>[w*(.04+u*.92),h*(.1+v*.74+Math.sin(u*Math.PI*1.7)*.07-u*.05)]
  for(let i=0;i<cx;i++)for(let j=0;j<cy;j++){const q=[P(i/cx,j/cy),P((i+1)/cx,j/cy),P((i+1)/cx,(j+1)/cy),P(i/cx,(j+1)/cy)];g.fillStyle=(i+j)%2?b:a;g.beginPath();q.forEach((p,k)=>k?g.lineTo(...p):g.moveTo(...p));g.closePath();g.fill();g.strokeStyle=(i+j)%2?b:a;g.lineWidth=.6;g.stroke()}
  g.fillStyle=a;g.fillRect(0,h*.04,w*.035,h*.96)}},
 {id:'checker-strip',name:'Checker Strip',price:110,aspect:8,draw(g,w,h,a,b){const n=16;for(let i=0;i<n;i++)for(let j=0;j<2;j++){g.fillStyle=(i+j)%2?b:a;g.fillRect(i*w/n,j*h/2,w/n+.5,h/2+.5)}}},
 {id:'checker-fade',name:'Checker Fade',price:140,aspect:3,draw(g,w,h,a){const cols=15,rows=5,s=h/rows;g.fillStyle=a;for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){if((i+j)%2)continue;const k=Math.max(0,1-Math.pow(i/cols,1.3));const z=s*k;g.fillRect(i*s+(s-z)/2,j*s+(s-z)/2,z,z)}}},
 {id:'laurel',name:'Laurel',price:150,aspect:1.1,draw(g,w,h,a){
  g.fillStyle=a;g.strokeStyle=a;g.lineCap='round';const cx=w/2,cy=h*.52,r=h*.36
  for(const sd of[-1,1]){
   g.beginPath();g.arc(cx,cy,r,Math.PI/2+sd*.25,Math.PI/2+sd*2.7,sd<0);g.lineWidth=h*.022;g.stroke()
   for(let i=0;i<7;i++){const t=.4+i*.33,ph=Math.PI/2+sd*t,x=cx+Math.cos(ph)*r,y=cy+Math.sin(ph)*r,k=1-i*.06
    const Tx=-sd*Math.sin(ph),Ty=sd*Math.cos(ph),Nx=Math.cos(ph),Ny=Math.sin(ph)
    for(const[m,len]of[[.8,.1],[-.55,.085]]){const dx=Tx+m*Nx,dy=Ty+m*Ny;g.save();g.translate(x,y);g.rotate(Math.atan2(dy,dx)+Math.PI/2);g.beginPath();g.ellipse(0,-h*len*k,h*.032*k,h*len*k,0,0,TAU);g.fill();g.restore()}}
   const ph=Math.PI/2+sd*2.75;g.save();g.translate(cx+Math.cos(ph)*r,cy+Math.sin(ph)*r);g.rotate(ph+(sd>0?0:Math.PI));g.beginPath();g.ellipse(0,0,h*.03,h*.07,0,0,TAU);g.fill();g.restore()}
  g.beginPath();g.moveTo(cx-h*.08,cy+r+h*.05);g.lineTo(cx,cy+r-h*.01);g.lineTo(cx+h*.08,cy+r+h*.05);g.lineWidth=h*.03;g.stroke()}},
 {id:'flags-crossed',name:'Crossed Flags',price:150,aspect:1.4,draw(g,w,h,a,b){
  const flag=(sd,chk)=>{g.save();g.translate(w/2-sd*w*.2,h*.97);g.rotate(sd*.5);g.fillStyle=a;rrect(g,-h*.02,-h*.92,h*.04,h*.92,h*.02);g.fill()
   const fw=sd*h*.6,fh=h*.4,Q=(u,v)=>[u*fw,-h*.9+v*fh+Math.sin(u*Math.PI*1.6)*h*.05]
   for(let i=0;i<5;i++)for(let j=0;j<3;j++){const q=[Q(i/5,j/3),Q((i+1)/5,j/3),Q((i+1)/5,(j+1)/3),Q(i/5,(j+1)/3)];g.fillStyle=chk?((i+j)%2?b:a):b;g.beginPath();q.forEach((p,k)=>k?g.lineTo(...p):g.moveTo(...p));g.closePath();g.fill();g.strokeStyle=g.fillStyle;g.lineWidth=.6;g.stroke()}
   g.restore()}
  flag(-1,false);flag(1,true)}},
 {id:'speedlines',name:'Speed Lines',price:110,aspect:4,draw(g,w,h,a){const R=rng(3);g.fillStyle=a;for(let i=0;i<9;i++){const y=(i+.5)/9*h,x0=w*(.05+R()*.45),t=h*(.03+R()*.04);rrect(g,x0,y-t/2,w-x0,t,t/2);g.fill()}}},
 {id:'tread',name:'Tyre Track',price:120,aspect:6,draw(g,w,h,a){g.fillStyle=a;const n=14,s=w/n;for(let i=0;i<n;i++){const x=i*s;poly(g,[[x/w,.08],[(x+s*.55)/w,.08],[(x+s*.85)/w,.46],[(x+s*.3)/w,.46]],w,h);g.fill();poly(g,[[(x+s*.3)/w,.54],[(x+s*.85)/w,.54],[(x+s*.55)/w,.92],[x/w,.92]],w,h);g.fill()}}},
 {id:'gantry',name:'Start Lights',price:130,aspect:3.4,draw(g,w,h,a,b){g.fillStyle=b;rrect(g,0,0,w,h,h*.22);g.fill();for(let i=0;i<5;i++){g.fillStyle=a;g.beginPath();g.arc(w*(.13+i*.185),h/2,h*.3,0,TAU);g.fill()}}},
 {id:'wings',name:'Winged Badge',price:160,aspect:2.6,draw(g,w,h,a,b){
  g.fillStyle=a;for(const sd of[-1,1])for(let i=0;i<4;i++){const y=h*(.22+i*.16),x0=w/2+sd*w*.1,x1=w/2+sd*w*(.5-i*.075);g.beginPath();g.moveTo(x0,y);g.lineTo(x1,y-h*.04);g.lineTo(x1-sd*w*.04,y+h*.1);g.lineTo(x0,y+h*.12);g.closePath();g.fill()}
  g.fillStyle=b;g.beginPath();g.moveTo(w/2,h*.04);g.lineTo(w*.6,h*.3);g.lineTo(w/2,h*.96);g.lineTo(w*.4,h*.3);g.closePath();g.fill()}},
 {id:'p1',name:'P1 Board',price:140,aspect:1.5,text:true,draw(g,w,h,a,b){g.fillStyle=a;rrect(g,0,0,w,h,h*.12);g.fill();fitText(g,'P1',w*.12,h*.14,w*.76,h*.72,{fill:b,italic:true,weight:900})}}
])

lib('Geometric',130,[W,RED],[
 {id:'shards',name:'Shatter',price:150,aspect:2.2,draw(g,w,h,a,b){
  const R=rng(11),cols=11,rows=5,pts=[]
  for(let j=0;j<=rows;j++){pts[j]=[];for(let i=0;i<=cols;i++)pts[j][i]=[(i+(R()-.5)*.6)/cols,(j+(R()-.5)*.6)/rows]}
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)for(const tri of[[pts[j][i],pts[j][i+1],pts[j+1][i]],[pts[j][i+1],pts[j+1][i+1],pts[j+1][i]]]){
   const cx=(tri[0][0]+tri[1][0]+tri[2][0])/3;if(R()>1.15-cx*1.05)continue
   const k=1-cx*.75,cy=(tri[0][1]+tri[1][1]+tri[2][1])/3;g.fillStyle=R()<.22?b:a;poly(g,tri.map(p=>[cx+(p[0]-cx)*k*.92,cy+(p[1]-cy)*k*.92]),w,h);g.fill()}}},
 {id:'hex-fade',name:'Hex Fade',price:140,aspect:1.8,draw(g,w,h,a){const r=h/9;g.fillStyle=a;for(let j=0;j<6;j++)for(let i=0;i<12;i++){const x=r+i*r*1.55,y=r+j*r*1.73+(i%2)*r*.866;const t=x/w;if(x>w-r*.5||y>h-r*.4)continue;const k=Math.max(0,1-t*1.08);if(k<.08)continue;g.beginPath();hexPath(g,x,y,r*.92*k);g.fill()}}},
 {id:'rings',name:'Target',price:110,draw(g,w,h,a,b){for(let i=0;i<4;i++){g.fillStyle=i%2?b:a;g.beginPath();g.ellipse(w/2,h/2,w/2*(1-i*.24),h/2*(1-i*.24),0,0,TAU);g.fill()}}},
 {id:'zigzag',name:'Zigzag',price:120,aspect:5,draw(g,w,h,a){g.strokeStyle=a;g.lineWidth=h*.24;g.lineJoin='miter';g.beginPath();for(let i=0;i<=10;i++)g.lineTo(w*(.02+i*.096),h*(i%2?.82:.18));g.stroke()}},
 {id:'cubes',name:'Iso Cubes',price:160,aspect:1.3,draw(g,w,h,a,b){
  const s=h/4.2,dx=s*.866;const cube=(x,y)=>{g.fillStyle=a;g.beginPath();g.moveTo(x,y-s);g.lineTo(x+dx,y-s/2);g.lineTo(x,y);g.lineTo(x-dx,y-s/2);g.closePath();g.fill();g.fillStyle=shade(a,-.3);g.beginPath();g.moveTo(x-dx,y-s/2);g.lineTo(x,y);g.lineTo(x,y+s);g.lineTo(x-dx,y+s/2);g.closePath();g.fill();g.fillStyle=b;g.beginPath();g.moveTo(x+dx,y-s/2);g.lineTo(x,y);g.lineTo(x,y+s);g.lineTo(x+dx,y+s/2);g.closePath();g.fill()}
  const pos=[[0,0],[2,0],[1,1.5],[3,1.5],[-1,1.5],[0,3],[2,3]];for(const[i,j]of pos)cube(w/2+(i-1)*dx,h*.27+j*s*.97)}},
 {id:'circuit',name:'Circuit',price:150,aspect:2.4,draw(g,w,h,a){
  const R=rng(5);g.strokeStyle=a;g.fillStyle=a;g.lineWidth=h*.03;g.lineCap='round';g.lineJoin='round'
  for(let i=0;i<9;i++){let x=0,y=h*(.08+i*.105);g.beginPath();g.moveTo(x,y);const end=w*(.35+R()*.6);while(x<end){const run=w*(.06+R()*.16);x=Math.min(end,x+run);g.lineTo(x,y);if(x<end&&R()<.6){const d=(R()<.5?-1:1)*h*.105;if(y+d>h*.04&&y+d<h*.96){x+=Math.abs(d);y+=d;g.lineTo(x,y)}}}g.stroke();g.beginPath();g.arc(x,y,h*.035,0,TAU);g.fill()}}},
 {id:'waves',name:'Wave Lines',price:120,aspect:4,draw(g,w,h,a){g.strokeStyle=a;g.lineWidth=h*.06;g.lineCap='round';for(let i=0;i<5;i++){g.beginPath();for(let x=0;x<=w;x+=w/80)g.lineTo(x,h*(.14+i*.18)+Math.sin(x/w*TAU*1.5+i*.5)*h*.07);g.stroke()}}},
 {id:'halftone',name:'Halftone Fade',price:130,aspect:3,draw(g,w,h,a){const rows=7,s=h/rows;g.fillStyle=a;for(let j=0;j<rows;j++)for(let x=s/2+(j%2)*s/2;x<w;x+=s){const r=s*.5*Math.max(0,1-x/w*1.05);if(r<s*.05)continue;g.beginPath();g.arc(x,s/2+j*s,r,0,TAU);g.fill()}}},
 {id:'tri-fade',name:'Delta Fade',price:130,aspect:4,draw(g,w,h,a){g.fillStyle=a;const n=12,s=w/n;for(let i=0;i<n;i++){const k=1-i/n;for(const up of[0,1]){const cx=i*s+s/2+up*s/2,z=s*k*.95;if(cx>w)continue;g.beginPath();if(up){g.moveTo(cx,h*.5+z*.05);g.lineTo(cx-z/2,h*.5+z*.9);g.lineTo(cx+z/2,h*.5+z*.9)}else{g.moveTo(cx,h*.5-z*.05);g.lineTo(cx-z/2,h*.5-z*.9);g.lineTo(cx+z/2,h*.5-z*.9)}g.closePath();g.fill()}}}},
 {id:'hatch',name:'Hatch Block',price:120,aspect:2,draw(g,w,h,a){g.save();poly(g,[[.12,0],[1,0],[.88,1],[0,1]],w,h);g.clip();g.strokeStyle=a;g.lineWidth=h*.07;for(let x=-h;x<w+h;x+=h*.2){g.beginPath();g.moveTo(x,h);g.lineTo(x+h,0);g.stroke()}g.restore()}},
 {id:'sunburst',name:'Sunburst',price:150,draw(g,w,h,a){g.fillStyle=a;const n=18;for(let i=0;i<n;i++){const a0=i/n*TAU,a1=a0+TAU/n*.5;g.beginPath();g.moveTo(w/2,h/2);g.lineTo(w/2+Math.cos(a0)*w/2,h/2+Math.sin(a0)*h/2);g.lineTo(w/2+Math.cos(a1)*w/2,h/2+Math.sin(a1)*h/2);g.closePath();g.fill()}}},
 {id:'pixel-fade',name:'Pixel Fade',price:140,aspect:3,draw(g,w,h,a,b){const R=rng(9),rows=8,s=h/rows,cols=Math.ceil(w/s);for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){const t=i/cols;if(R()>1.05-t*1.1)continue;g.fillStyle=R()<.15?b:a;g.fillRect(i*s+s*.06,j*s+s*.06,s*.88,s*.88)}}}
])

const sponsor=(id,name,price,c,icon,word,sub,o={})=>({id,name,price,aspect:o.aspect||3.6,text:true,c,draw(g,w,h,a,b){
 const iw=icon?h*(o.iw||1):0
 if(o.box){g.fillStyle=o.box==='a'?a:b;poly(g,[[.04,0],[1,0],[.96,1],[0,1]],w,h);g.fill()}
 if(icon){g.save();g.translate(o.box?h*.25:0,0);icon(g,iw,h,a,b);g.restore()}
 const tx=(o.box?h*.32:0)+iw+(icon?h*.18:0),tw=w-tx-(o.box?h*.3:0),tc=o.box?(o.box==='a'?b:a):a
 if(sub){fitText(g,word,tx,h*.06,tw,h*.6,{fill:tc,italic:o.italic,font:o.font||'Race',weight:900,align:'l'});fitText(g,sub,tx,h*.72,tw,h*.24,{fill:o.subc==='a'?a:b,font:'Digits',weight:700,align:'l'})}
 else fitText(g,word,tx,h*.12,tw,h*.76,{fill:tc,italic:o.italic,font:o.font||'Race',weight:900,align:'l'})
}})
lib('Sponsors',150,[W,RED],[
 sponsor('sp-redline','Redline',160,[W,RED],(g,w,h,a,b)=>{g.lineWidth=h*.1;g.strokeStyle=a;g.beginPath();g.arc(w/2,h*.6,w*.4,Math.PI*.8,Math.PI*2.2);g.stroke();g.strokeStyle=b;g.beginPath();g.arc(w/2,h*.6,w*.4,Math.PI*1.85,Math.PI*2.2);g.stroke();g.save();g.translate(w/2,h*.6);g.rotate(-.5);g.fillStyle=b;poly(g,[[-.05,0],[.05,0],[.01,-.42],[-.01,-.42]],w,h);g.fill();g.restore()},'REDLINE','PERFORMANCE PARTS',{italic:true,aspect:3.8}),
 sponsor('sp-apex','Apex Oil',150,[W,'#ffb000'],(g,w,h,a,b)=>{g.fillStyle=b;g.beginPath();g.moveTo(w/2,h*.04);g.bezierCurveTo(w*.62,h*.3,w*.95,h*.5,w*.95,h*.7);g.arc(w/2,h*.7,w*.45,0,Math.PI);g.bezierCurveTo(w*.05,h*.5,w*.38,h*.3,w/2,h*.04);g.fill();g.fillStyle=a;g.beginPath();g.ellipse(w*.36,h*.68,w*.09,h*.14,-.4,0,TAU);g.fill()},'APEX OIL','SYNTHETIC RACING LUBRICANTS',{aspect:3.4,iw:.75}),
 sponsor('sp-nine','Nine Motorsport',170,[W,RED],(g,w,h,a,b)=>{g.fillStyle=b;g.beginPath();g.arc(w/2,h/2,w*.48,0,TAU);g.fill();fitText(g,'9',w*.22,h*.18,w*.56,h*.64,{fill:a,weight:900,italic:true})},'NINE','MOTORSPORT',{aspect:2.6,subc:'a'}),
 sponsor('sp-torque','Torque Tyres',150,[W,'#ffd21f'],(g,w,h,a,b)=>{g.fillStyle=a;g.beginPath();g.arc(w/2,h/2,w*.48,0,TAU);g.arc(w/2,h/2,w*.26,0,TAU,true);g.fill();g.fillStyle=b;g.beginPath();g.arc(w/2,h/2,w*.15,0,TAU);g.fill();g.save();g.globalCompositeOperation='destination-out';for(let i=0;i<16;i++){const t=i/16*TAU;g.beginPath();g.arc(w/2+Math.cos(t)*w*.49,h/2+Math.sin(t)*h*.49,w*.045,0,TAU);g.fill()}g.restore()},'TORQUE','TYRES · TRACK COMPOUND',{aspect:3.4}),
 sponsor('sp-volta','Volta Energy',160,['#c6ff1a',BLK],(g,w,h,a,b)=>{g.fillStyle=b;g.beginPath();hexPath(g,w/2,h/2,w*.5,Math.PI/6);g.fill();g.fillStyle=a;poly(g,[[.58,.1],[.26,.56],[.48,.56],[.38,.9],[.74,.42],[.52,.42],[.66,.1]],w,h);g.fill()},'VOLTA','ENERGY DRINK',{italic:true,aspect:3,subc:'a'}),
 sponsor('sp-kestrel','Kestrel Brakes',150,[W,RED],(g,w,h,a,b)=>{for(let i=0;i<3;i++){g.fillStyle=i===1?b:a;poly(g,[[.0+i*.22,.12],[.3+i*.22,.12],[.62+i*.22,.5],[.3+i*.22,.88],[0+i*.22,.88],[.32+i*.22,.5]],w*.75,h);g.fill()}},'KESTREL','BRAKE SYSTEMS',{italic:true,aspect:3.9,iw:1.1}),
 sponsor('sp-nova','Nova Fuel',140,[W,'#16c2d5'],(g,w,h,a,b)=>{g.fillStyle=b;g.beginPath();starPath(g,w/2,h/2,4,w*.5,w*.13,0);g.fill();g.fillStyle=a;g.beginPath();starPath(g,w/2,h/2,4,w*.26,w*.07,Math.PI/4);g.fill()},'NOVA','RACE FUEL',{aspect:2.8}),
 sponsor('sp-gridline','Gridline Racing',155,[W,RED],null,'GRIDLINE',0,{box:'b',italic:true,aspect:4.2}),
 sponsor('sp-meridian','Meridian Timing',165,[W,'#b08d57'],(g,w,h,a,b)=>{g.strokeStyle=a;g.lineWidth=w*.08;g.beginPath();g.arc(w/2,h*.56,w*.38,0,TAU);g.stroke();g.fillStyle=a;g.fillRect(w*.42,h*.02,w*.16,h*.1);g.strokeStyle=b;g.lineCap='round';g.beginPath();g.moveTo(w/2,h*.56);g.lineTo(w*.68,h*.36);g.stroke()},'MERIDIAN','PRECISION TIMING',{aspect:3.9,iw:.85}),
 sponsor('sp-vanta','Vanta Carbon',150,[W,'#8a919c'],(g,w,h,a,b)=>{g.fillStyle=a;poly(g,[[.5,0],[1,.5],[.5,1],[0,.5]],w,h);g.fill();g.fillStyle=b;poly(g,[[.5,.22],[.78,.5],[.5,.78],[.22,.5]],w,h);g.fill();g.fillStyle=a;poly(g,[[.5,.38],[.62,.5],[.5,.62],[.38,.5]],w,h);g.fill()},'VANTA','CARBON COMPOSITES',{aspect:3.4})
])

// Numbers: the layer's text.value is the number shown (defaults to 9).
const num=(id,name,aspect,c,fn)=>({id,name,price:120,aspect,text:true,number:true,c,draw(g,w,h,a,b,o){fn(g,w,h,a,b,String(o?.text??'9').slice(0,3)||'9')}})
lib('Numbers',120,[BLK,W],[
 num('num-roundel','Roundel',1,[BLK,W],(g,w,h,a,b,n)=>{g.fillStyle=b;g.beginPath();g.ellipse(w/2,h/2,w/2,h/2,0,0,TAU);g.fill();fitText(g,n,w*.2,h*.22,w*.6,h*.56,{fill:a,weight:900})}),
 num('num-plate','Square Plate',.9,[BLK,W],(g,w,h,a,b,n)=>{g.fillStyle=b;rrect(g,0,0,w,h,w*.1);g.fill();fitText(g,n,w*.12,h*.14,w*.76,h*.72,{fill:a,weight:900})}),
 num('num-bold','Bold Italic',1.1,[W,BLK],(g,w,h,a,b,n)=>fitText(g,n,w*.06,h*.06,w*.88,h*.88,{fill:a,stroke:b,lw:h*.08,italic:true,weight:900})),
 num('num-outline','Outline',1.1,[W,RED],(g,w,h,a,b,n)=>{fitText(g,n,w*.06,h*.06,w*.88,h*.88,{fill:null,stroke:b,lw:h*.1,italic:true,weight:900});fitText(g,n,w*.06,h*.06,w*.88,h*.88,{fill:null,stroke:a,lw:h*.04,italic:true,weight:900})}),
 num('num-panel','Endurance Panel',1.45,[BLK,W],(g,w,h,a,b,n)=>{g.fillStyle=b;g.fillRect(0,0,w,h);g.strokeStyle=a;g.lineWidth=h*.04;g.strokeRect(h*.07,h*.07,w-h*.14,h*.86);fitText(g,n,w*.14,h*.18,w*.72,h*.64,{fill:a,weight:900,font:'Digits'})}),
 num('num-shield','Shield',.85,[W,'#0a2a6b'],(g,w,h,a,b,n)=>{g.fillStyle=b;g.beginPath();g.moveTo(0,0);g.lineTo(w,0);g.lineTo(w,h*.55);g.quadraticCurveTo(w,h*.85,w/2,h);g.quadraticCurveTo(0,h*.85,0,h*.55);g.closePath();g.fill();fitText(g,n,w*.14,h*.12,w*.72,h*.6,{fill:a,weight:900})}),
 num('num-slant','Slant Tag',1.6,[W,RED],(g,w,h,a,b,n)=>{g.fillStyle=b;poly(g,[[.18,0],[1,0],[.82,1],[0,1]],w,h);g.fill();fitText(g,n,w*.2,h*.14,w*.6,h*.72,{fill:a,weight:900,italic:true})})
])

lib('Tribal & Splash',190,[RED,BLK],[
 {id:'splash',name:'Paint Splash',price:200,aspect:1.35,c:['#ff2d7a',BLK],draw(g,w,h,a){
  const R=rng(21);g.fillStyle=a;g.beginPath();blob(g,w*.5,h*.5,w*.28,h*.32,R,22,.5);g.fill()
  for(let i=0;i<16;i++){const t=R()*TAU,d=.34+R()*.18,len=.06+R()*.16,r=h*(.02+R()*.05);const x0=w/2+Math.cos(t)*w*d*.6,y0=h/2+Math.sin(t)*h*d*.7;const x1=w/2+Math.cos(t)*w*(d+len)*.75,y1=h/2+Math.sin(t)*h*(d+len)*.85
   g.beginPath();g.moveTo(w/2+Math.cos(t+.08)*w*.25,h/2+Math.sin(t+.08)*h*.28);g.lineTo(x1,y1);g.lineTo(w/2+Math.cos(t-.08)*w*.25,h/2+Math.sin(t-.08)*h*.28);g.fill();g.beginPath();g.arc(x1,y1,r,0,TAU);g.fill()}
  for(let i=0;i<26;i++){const t=R()*TAU,d=.55+R()*.4;g.beginPath();g.arc(w/2+Math.cos(t)*w*.5*d,h/2+Math.sin(t)*h*.5*d,h*(.006+R()*.02),0,TAU);g.fill()}}},
 {id:'splatter',name:'Splatter Trail',price:180,aspect:3.2,c:['#16c2d5',BLK],draw(g,w,h,a){
  const R=rng(4);g.fillStyle=a;for(let i=0;i<70;i++){const t=Math.pow(R(),1.4),x=w*(.04+t*.92),y=h*(.5+(R()-.5)*(.25+t*.6)),s=h*(.11*(1-t)+.012)*(.5+R());g.beginPath();g.ellipse(x,y,s*(1+t*2.2),s,0,0,TAU);g.fill()}
  g.beginPath();blob(g,w*.08,h*.5,w*.08,h*.3,R,12,.4);g.fill()}},
 {id:'drips',name:'Drips',price:170,aspect:2.4,draw(g,w,h,a){
  const R=rng(8);g.fillStyle=a;g.beginPath();g.moveTo(0,0);g.lineTo(w,0);let x=w;g.lineTo(w,h*.2)
  while(x>0){const dw=w*(.04+R()*.07),len=h*(.2+R()*.7),cx=x-dw/2,nx=x-dw;g.lineTo(x,h*.2+R()*h*.06);if(R()<.62){g.lineTo(cx+dw*.22,len-dw*.4);g.arc(cx,len-dw*.4,dw*.22,0,Math.PI);g.lineTo(cx-dw*.22,h*.24)}x=nx}
  g.lineTo(0,h*.22);g.closePath();g.fill()}},
 {id:'brush',name:'Brush Stroke',price:170,aspect:4,draw(g,w,h,a){
  const R=rng(14);g.fillStyle=a;g.beginPath();const N=60;for(let i=0;i<=N;i++){const t=i/N;g.lineTo(w*t,h*(.18+Math.sin(t*3)*.04+(R()-.5)*.05*(t>.85?3:1)))}for(let i=N;i>=0;i--){const t=i/N;g.lineTo(w*t*(1-(R()*.05)*(t>.8?1:0)),h*(.82-Math.sin(t*2.5)*.05+(R()-.5)*.05))}g.closePath();g.fill()
  g.globalCompositeOperation='destination-out';for(let i=0;i<12;i++){const y=h*(.25+R()*.55),x0=w*(.3+R()*.5);g.fillRect(x0,y,w-x0,h*(.006+R()*.014))}g.globalCompositeOperation='source-over'}},
 {id:'tribal-swirl',name:'Tribal Swirl',price:220,draw(g,w,h,a){
  g.fillStyle=a;for(let i=0;i<5;i++){g.save();g.translate(w/2,h/2);g.rotate(i*TAU/5);g.beginPath();g.moveTo(0,-h*.06);g.bezierCurveTo(w*.3,-h*.1,w*.48,h*.06,w*.36,h*.34);g.bezierCurveTo(w*.34,h*.12,w*.2,0,0,h*.06);g.closePath();g.fill();g.restore()}
  g.beginPath();g.arc(w/2,h/2,h*.1,0,TAU);g.fill()}},
 {id:'tribal-sweep',name:'Tribal Sweep',price:240,aspect:4,draw(g,w,h,a){
  g.fillStyle=a;g.beginPath();g.moveTo(0,h*.5);g.bezierCurveTo(w*.25,h*.1,w*.6,h*.34,w,h*.06);g.bezierCurveTo(w*.62,h*.52,w*.28,h*.38,0,h*.5);g.fill()
  const spike=(x,y,dx,dy,s)=>{g.beginPath();g.moveTo(x-s,y);g.quadraticCurveTo(x+dx*.3,y+dy*.6,x+dx,y+dy);g.quadraticCurveTo(x+dx*.6,y+dy*.3,x+s,y);g.fill()}
  spike(w*.2,h*.36,w*.12,-h*.34,w*.04);spike(w*.4,h*.32,w*.14,-h*.3,w*.035);spike(w*.3,h*.42,w*.18,h*.48,w*.05);spike(w*.56,h*.3,w*.16,h*.5,w*.04);spike(w*.72,h*.22,w*.12,-h*.2,w*.03)}},
 {id:'claws',name:'Claw Marks',price:180,aspect:1.1,draw(g,w,h,a){g.fillStyle=a;for(let i=0;i<3;i++){const x=w*(.18+i*.27);g.beginPath();g.moveTo(x,h*.02);g.quadraticCurveTo(x+w*.2,h*.45,x+w*.06,h*.98);g.quadraticCurveTo(x+w*.12,h*.45,x-w*.03,h*.06);g.closePath();g.fill()}}},
 {id:'spray',name:'Spray Burst',price:160,draw(g,w,h,a){const R=rng(31);g.fillStyle=a;for(let i=0;i<900;i++){const t=R()*TAU,r=Math.pow(R(),.6)*.5,k=1-r*1.6;g.globalAlpha=clamp(.25+k,0,1);g.beginPath();g.arc(w/2+Math.cos(t)*r*w,h/2+Math.sin(t)*r*h,h*(.004+R()*.012),0,TAU);g.fill()}g.globalAlpha=1;g.beginPath();blob(g,w/2,h/2,w*.17,h*.17,R,12,.3);g.fill()}}
])

lib('Patterns',200,['#2b2f36',BLK],[
 {id:'pat-carbon',name:'Carbon Weave',price:220,aspect:1.5,draw(g,w,h,a,b){g.fillStyle=b;g.fillRect(0,0,w,h);const s=h/16;for(let i=0;i*s<w;i++)for(let j=0;j<16;j++){const hor=((i>>1)+(j>>1))%2===0,x=i*s,y=j*s;const gr=hor?g.createLinearGradient(x,y,x,y+s):g.createLinearGradient(x,y,x+s,y);gr.addColorStop(0,shade(a,-.4));gr.addColorStop(.5,shade(a,.18));gr.addColorStop(1,shade(a,-.4));g.fillStyle=gr;g.fillRect(x+s*.04,y+s*.04,s*.92,s*.92)}}},
 {id:'pat-honeycomb',name:'Honeycomb',price:180,aspect:1.5,c:[W,W],draw(g,w,h,a){const r=h/12;g.strokeStyle=a;g.lineWidth=r*.18;for(let i=0;i*r*1.5<w+r;i++)for(let j=-1;j*r*1.73<h+r;j++){g.beginPath();hexPath(g,i*r*1.5,j*r*1.73+(i%2)*r*.866,r*.9);g.stroke()}}},
 {id:'pat-camo',name:'Woodland Camo',price:210,aspect:1.5,c:['#4a5a2e','#2a2f1c'],draw(g,w,h,a,b){const R=rng(41);g.fillStyle=mixc(a,'#c9b98a',.35);g.fillRect(0,0,w,h);for(const col of[a,b,shade(b,-.45)]){g.fillStyle=col;for(let i=0;i<26;i++){g.beginPath();blob(g,R()*w,R()*h,h*(.08+R()*.12),h*(.05+R()*.08),R,9,.8);g.fill()}}}},
 {id:'pat-digicamo',name:'Digital Camo',price:210,aspect:1.5,c:['#7b818a','#2b2f36'],draw(g,w,h,a,b){const R=rng(42),s=h/24,cols=Math.ceil(w/s);const tone=[shade(a,.45),a,b,shade(b,-.5)];for(let i=0;i<cols;i++)for(let j=0;j<24;j++){const n=Math.sin(i*.31+Math.sin(j*.23)*2.1)+Math.cos(j*.37+Math.sin(i*.17)*1.7)+R()*.9;g.fillStyle=tone[clamp(Math.floor((n+2)*1.1),0,3)];g.fillRect(i*s,j*s,s+.5,s+.5)}}},
 {id:'pat-hound',name:'Houndstooth',price:190,aspect:1.5,c:[BLK,W],draw(g,w,h,a,b){g.fillStyle=b;g.fillRect(0,0,w,h);g.fillStyle=a;const s=h/8;for(let i=0;i*s<w;i++)for(let j=0;j<8;j++){const x=i*s,y=j*s;g.beginPath();g.moveTo(x,y);g.lineTo(x+s*.5,y);g.lineTo(x+s,y+s*.5);g.lineTo(x+s,y+s);g.lineTo(x+s*.75,y+s*.75);g.lineTo(x+s*.75,y+s*1.25);g.lineTo(x+s*.5,y+s);g.lineTo(x,y+s*.5);g.lineTo(x+s*.25,y+s*.25);g.lineTo(x-s*.25,y+s*.25);g.closePath();g.fill()}}},
 {id:'pat-chevrons',name:'Chevron Field',price:170,aspect:1.5,c:[W,RED],draw(g,w,h,a){g.strokeStyle=a;g.lineWidth=h*.06;g.lineJoin='miter';for(let j=-1;j<8;j++){g.beginPath();for(let i=0;i<=Math.ceil(w/(h*.2));i++)g.lineTo(i*h*.2,j*h*.16+(i%2)*h*.1);g.stroke()}}},
 {id:'pat-dots',name:'Polka Dots',price:160,aspect:1.5,c:[W,W],draw(g,w,h,a){const s=h/7;g.fillStyle=a;for(let j=0;j<8;j++)for(let i=0;i*s<w+s;i++){g.beginPath();g.arc(i*s+(j%2)*s/2,j*s,s*.26,0,TAU);g.fill()}}},
 {id:'pat-tiger',name:'Tiger Stripe',price:230,aspect:1.5,c:[BLK,BLK],draw(g,w,h,a){const R=rng(55);g.fillStyle=a;for(let i=0;i<18;i++){const x=w*(i/18+R()*.03),top=R()<.5,len=h*(.35+R()*.45),bw=w*(.018+R()*.022);g.beginPath();const y0=top?0:h,dir=top?1:-1;g.moveTo(x-bw,y0);g.bezierCurveTo(x+w*.04,y0+dir*len*.3,x-w*.05,y0+dir*len*.7,x+w*.02,y0+dir*len);g.bezierCurveTo(x-w*.02,y0+dir*len*.6,x+w*.06,y0+dir*len*.35,x+bw,y0);g.closePath();g.fill()}}},
 {id:'pat-topo',name:'Topographic',price:200,aspect:1.5,c:[W,W],draw(g,w,h,a){g.strokeStyle=a;g.lineWidth=h*.008;const R=rng(61);for(const[cx,cy]of[[.25,.35],[.7,.6],[.5,.95],[.95,.15]]){const ph=R()*6;for(let k=1;k<11;k++){g.beginPath();for(let i=0;i<=64;i++){const t=i/64*TAU,r=h*.045*k*(1+.18*Math.sin(t*3+ph+k*.3)+.1*Math.sin(t*5-ph));g.lineTo(cx*w+Math.cos(t)*r*1.3,cy*h+Math.sin(t)*r)}g.stroke()}}}},
 {id:'pat-checker',name:'Checkerboard',price:170,aspect:1.5,c:[W,BLK],draw(g,w,h,a,b){const s=h/8;for(let i=0;i*s<w;i++)for(let j=0;j<8;j++){g.fillStyle=(i+j)%2?b:a;g.fillRect(i*s,j*s,s+.5,s+.5)}}},
 {id:'pat-plate',name:'Diamond Plate',price:200,aspect:1.5,c:['#c9ccd2','#7b818a'],draw(g,w,h,a,b){g.fillStyle=b;g.fillRect(0,0,w,h);const s=h/9;for(let i=0;i*s<w+s;i++)for(let j=0;j<10;j++){const x=i*s,y=j*s,r=(i+j)%2?.785:-.785;g.save();g.translate(x,y);g.rotate(r);g.fillStyle=shade(a,.25);g.beginPath();g.ellipse(0,-s*.02,s*.36,s*.09,0,0,TAU);g.fill();g.fillStyle=shade(b,-.35);g.beginPath();g.ellipse(0,s*.03,s*.36,s*.08,0,0,TAU);g.fill();g.fillStyle=a;g.beginPath();g.ellipse(0,0,s*.34,s*.08,0,0,TAU);g.fill();g.restore()}}}
])

export const CATEGORIES=[...new Set(DECALS.map(d=>d.category))]
const DECAL=new Map(DECALS.map(d=>[d.id,d]))
export const decalById=id=>DECAL.get(id)
export const TEXT_PRICE=150,NUMBER_PRICE=120

// ---------------------------------------------------------------- layers
// Layer: {id, decal | text:{value,font,weight,italic,outline}, view:'side'|'left'|'right'|'top',
//         x (0 nose .. 1 tail), y (side: 0 floor .. 1 roof; top: 0 car's left edge .. 1 right edge),
//         scale (box width as a fraction of car length), sx, sy (stretch), rot (deg, clockwise as seen),
//         flipX, flipY, color, color2, opacity, mirror, hidden}
export function newLivery(){return{version:1,layers:[]}}
export function makeLayer(o={}){
 const d=o.decal?DECAL.get(o.decal):null
 return{id:uid(),view:'side',x:.5,y:.5,scale:d?.aspect>2?.4:.16,sx:1,sy:1,rot:0,flipX:false,flipY:false,color:d?.c?.[0]??'#f4f4f4',color2:d?.c?.[1]??'#ff2a2a',opacity:1,mirror:false,...o}
}
const isText=l=>!!l.text&&!l.decal
const lettered=l=>isText(l)||!!DECAL.get(l.decal)?.text
function layerAspect(l){
 if(isText(l)){const t=l.text,m=measure(t.value||' ',t.font||'Race',t.weight||800,!!t.italic);return clamp(m.w/m.h,.05,40)}
 return DECAL.get(l.decal)?.aspect||1
}
function faceOf(l){return l.view==='top'?'top':l.view==='right'?'right':'left'}
const mirrored=l=>l.view==='side'||!!l.mirror
// Every placement of a layer on a face: the layer itself plus its mirrored copy.
// ix: 0..1 across the view as seen (left edge -> right edge); iy: 0..1 bottom -> top as seen.
function instances(l,face){
 const out=[],f=faceOf(l),txt=lettered(l)
 const hx=face==='right'
 if(f===face)out.push({l,face,ix:hx?1-l.x:l.x,iy:l.y,rot:l.rot||0,fx:!!l.flipX,fy:!!l.flipY,hs:hx?-1:1,vs:1,rs:1,off:0,copy:false})
 if(mirrored(l)){
  if((f==='left'&&face==='right')||(f==='right'&&face==='left'))
   out.push({l,face,ix:hx?1-l.x:l.x,iy:l.y,rot:-(l.rot||0),fx:txt?!!l.flipX:!l.flipX,fy:!!l.flipY,hs:hx?-1:1,vs:1,rs:-1,off:0,copy:true})
  if(f==='top'&&face==='top')
   out.push(txt?{l,face,ix:l.x,iy:1-l.y,rot:180-(l.rot||0),fx:!!l.flipX,fy:!!l.flipY,hs:1,vs:-1,rs:-1,off:180,copy:true}
    :{l,face,ix:l.x,iy:1-l.y,rot:-(l.rot||0),fx:!!l.flipX,fy:!l.flipY,hs:1,vs:-1,rs:-1,off:0,copy:true})
 }
 return out
}
// Box of a layer in metres.
function boxOf(l,size){const L=size[0],a=layerAspect(l),w=(l.scale||.1)*(l.sx??1)*L,h=(l.scale||.1)*(l.sy??1)*L/a;return[w,h]}
const MARG=[.04,.07,.1] // margins around the car box as fractions of L, W, H
function faceRect(face,size){const[L,W,H]=size,B=face==='top'?W:H;return{A:L,B,mA:L*MARG[0],mB:B*(face==='top'?MARG[1]:MARG[2])}}

// ---------------------------------------------------------------- sprites
// Each decal/text is rasterised once per (content, colour, resolution bucket) and reused, so
// redrawing the atlas or the editor while dragging is a handful of drawImage calls.
const spriteCache=new Map();let spritePixels=0
function spriteFor(l,pw,ph){
 const big=Math.max(pw,ph),bucket=Math.min(2048,Math.max(24,Math.pow(1.25,Math.ceil(Math.log(big)/Math.log(1.25)))))
 const k=bucket/big,sw=Math.max(4,Math.round(pw*k)),sh=Math.max(4,Math.round(ph*k))
 const key=(l.decal||'T')+'|'+(l.text?JSON.stringify(l.text):'')+'|'+l.color+'|'+l.color2+'|'+sw+'x'+sh
 let s=spriteCache.get(key)
 if(s){spriteCache.delete(key);spriteCache.set(key,s);return s}
 const pad=Math.ceil(Math.max(sw,sh)*.06)+2
 const c=document.createElement('canvas');c.width=sw+pad*2;c.height=sh+pad*2
 const g=c.getContext('2d');g.translate(pad,pad)
 if(isText(l)){const t=l.text;fitText(g,t.value,0,0,sw,sh,{font:t.font||'Race',weight:t.weight||800,italic:!!t.italic,fill:l.color,stroke:t.outline?l.color2:null,lw:(t.outline||0)*sh*.12,stretch:true})}
 else{const d=DECAL.get(l.decal);if(d){g.save();d.draw(g,sw,sh,l.color||d.c[0],l.color2||d.c[1],{text:l.text?.value});g.restore()}}
 s={c,pad,sw,sh}
 spriteCache.set(key,s);spritePixels+=c.width*c.height
 while(spritePixels>24e6&&spriteCache.size>1){const[k0,v]=spriteCache.entries().next().value;spriteCache.delete(k0);spritePixels-=v.c.width*v.c.height}
 return s
}
// Draw one placement with the context already mapping face metres -> pixels.
function drawInstance(g,inst,size,fr){
 const l=inst.l,[bw,bh]=boxOf(l,size)
 const a=inst.ix*fr.A,b=(1-inst.iy)*fr.B
 g.save();g.translate(a,b);g.rotate(inst.rot*DEG);g.scale(inst.fx?-1:1,inst.fy?-1:1)
 const m=g.getTransform(),pw=bw*Math.hypot(m.a,m.b),ph=bh*Math.hypot(m.c,m.d)
 if(pw>.5&&ph>.5){
  const s=spriteFor(l,pw,ph),kx=bw/s.sw,ky=bh/s.sh
  g.globalAlpha*=clamp(l.opacity??1,0,1)
  g.drawImage(s.c,-bw/2-s.pad*kx,-bh/2-s.pad*ky,s.c.width*kx,s.c.height*ky)
 }
 g.restore()
}
function needsFonts(livery){return!fontsReady&&livery?.layers?.some(l=>lettered(l))}

// ---------------------------------------------------------------- atlas
// 2048x2048 atlas: rows [0,.25) LEFT side, [.25,.5) RIGHT side, [.5,1) TOP. Every region runs
// nose -> tail left to right; side regions top = roof, top region top = car's right (+X) edge.
const REGION={left:[0,0,1,.25],right:[0,.25,1,.25],top:[0,.5,1,.5]}
function paintAtlas(g,livery,size,res){
 g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,res,res)
 const layers=(livery?.layers||[]).filter(l=>!l.hidden)
 for(const face of['left','right','top']){
  const[u0,v0,uw,vh]=REGION[face],fr=faceRect(face,size)
  const rx=u0*res,ry=v0*res,rw=uw*res,rh=vh*res,sx=rw/(fr.A+2*fr.mA),sy=rh/(fr.B+2*fr.mB)
  g.save();g.beginPath();g.rect(rx+1,ry+2,rw-2,rh-4);g.clip()
  if(face==='right')g.setTransform(-sx,0,0,sy,rx+(fr.A+fr.mA)*sx,ry+fr.mB*sy)
  else g.setTransform(sx,0,0,sy,rx+fr.mA*sx,ry+fr.mB*sy)
  for(const l of layers)for(const inst of instances(l,face))drawInstance(g,inst,size,fr)
  g.restore()
 }
}
const atlasCache=new Map()
export function renderLivery(livery,size=[4.6,1.95,1.3],res=2048){
 const key=JSON.stringify([livery?.layers||[],size,res])
 let hit=atlasCache.get(key)
 if(hit)return hit
 const canvas=document.createElement('canvas');canvas.width=canvas.height=res
 const texture=atlasTexture(canvas)
 paintAtlas(canvas.getContext('2d'),livery,size,res)
 hit={texture,canvas}
 if(needsFonts(livery))whenFonts(()=>{paintAtlas(canvas.getContext('2d'),livery,size,res);texture.needsUpdate=true})
 atlasCache.set(key,hit);if(atlasCache.size>6)atlasCache.delete(atlasCache.keys().next().value)
 return hit
}
function atlasTexture(canvas){
 const t=new T.CanvasTexture(canvas)
 t.flipY=false;t.premultiplyAlpha=true;t.colorSpace=T.NoColorSpace;t.anisotropy=8
 t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter
 return t
}

// ---------------------------------------------------------------- shader hook
const EMPTY=new T.DataTexture(new Uint8Array(4),1,1);EMPTY.needsUpdate=true
const VERT_DECL=`
uniform mat4 lvCarInv;varying vec3 lvP;varying vec3 lvN;`
const VERT_BODY=`
{mat4 lvM=lvCarInv*modelMatrix;lvP=(lvM*vec4(transformed,1.)).xyz;lvN=mat3(lvM)*objectNormal;}`
const FRAG_DECL=`
uniform sampler2D lvMap;uniform float lvOn;uniform vec3 lvSize;uniform vec3 lvOff;uniform vec3 lvMarg;uniform float lvSatin;
varying vec3 lvP;varying vec3 lvN;
vec3 lvLin(vec3 c){return mix(c*.0773993808,pow(c*.9478672986+.0521327014,vec3(2.4)),step(.04045,c));}`
// Side views project along X (u=z, v=y), the top view along Y (u=z, v=x). The car-space
// normal picks the projection (outward side faces vs up faces), so graphics wrap over the
// curved shoulders and fade out on faces perpendicular to every view instead of smearing.
const FRAG_BODY=`
float lvA=0.;
if(lvOn>.5){
 vec3 lp=lvP-lvOff;vec3 ln=normalize(lvN);
 float lvL=lvSize.x,lvW=lvSize.y,lvH=lvSize.z;
 float lu=(lp.z+.5*lvL+lvMarg.x)/(lvL+2.*lvMarg.x);
 float lvs=(lvH-lp.y+lvMarg.z)/(lvH+2.*lvMarg.z);
 float lvt=(.5*lvW-lp.x+lvMarg.y)/(lvW+2.*lvMarg.y);
 float lr=step(0.,lp.x);
 float lks=ln.x*(lr*2.-1.),lkt=ln.y;
 float lcover=smoothstep(.2,.4,max(lks,lkt));
 float lwt=smoothstep(-.1,.1,lkt-lks);
 vec2 lgs=vec2(lu,lvs*.25),lgt=vec2(lu,lvt*.5);
 vec2 ldsx=dFdx(lgs),ldsy=dFdy(lgs),ldtx=dFdx(lgt),ldty=dFdy(lgt);
 vec4 lcs=vec4(0.),lct=vec4(0.);
 if(lwt<.999&&lu>0.&&lu<1.&&lvs>0.&&lvs<1.)lcs=textureGrad(lvMap,vec2(lu,(clamp(lvs,.004,.996)+lr)*.25),ldsx,ldsy);
 if(lwt>.001&&lu>0.&&lu<1.&&lvt>0.&&lvt<1.)lct=textureGrad(lvMap,vec2(lu,.5+clamp(lvt,.002,.998)*.5),ldtx,ldty);
 vec4 lc=mix(lcs,lct,lwt)*lcover;
 lvA=clamp(lc.a,0.,1.);
 if(lvA>.002)diffuseColor.rgb=mix(diffuseColor.rgb,lvLin(clamp(lc.rgb/lc.a,0.,1.)),lvA);
}`
const FRAG_ROUGH=`
roughnessFactor=mix(roughnessFactor,max(roughnessFactor,lvSatin),lvA);`
const FRAG_METAL=`
metalnessFactor=mix(metalnessFactor,.02,lvA*.9);`
const LVS=new WeakMap();let regVersion=0 // material -> {u: uniforms, atlas, root}
function install(mat){
 const st={u:{lvMap:{value:EMPTY},lvOn:{value:0},lvSize:{value:new T.Vector3(4.6,1.95,1.3)},lvOff:{value:new T.Vector3()},lvMarg:{value:new T.Vector3()},lvCarInv:{value:new T.Matrix4()},lvSatin:{value:.34}},atlas:null,root:null};LVS.set(mat,st)
 addHook(mat,'redline-livery',sh=>{
  Object.assign(sh.uniforms,st.u)
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>'+VERT_DECL).replace('#include <begin_vertex>','#include <begin_vertex>'+VERT_BODY)
  let f=sh.fragmentShader.replace('#include <common>','#include <common>'+FRAG_DECL)
  // Inserted after every colour hook (wraps, flake tint) so vinyl always sits on top of the paint.
  if(f.includes('#include <roughnessmap_fragment>'))f=f.replace('#include <roughnessmap_fragment>',FRAG_BODY+'\n#include <roughnessmap_fragment>'+FRAG_ROUGH)
  else f=f.replace('#include <color_fragment>','#include <color_fragment>'+FRAG_BODY)
  f=f.replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>'+FRAG_METAL)
  sh.fragmentShader=f
 })
 // Tracks the registered car root automatically at draw time (updateLivery registers it).
 const prev=mat.onBeforeRender
 mat.onBeforeRender=function(...a){prev.apply(this,a);if(st.root)st.u.lvCarInv.value.copy(st.root.matrixWorld).invert()}
 regVersion++
 return st
}
// material: one paint material or an array of them (e.g. paint + carbon hood) sharing one atlas.
// size: [length, width, height] of the car box in car-root metres (see measureCar); offset: car-root
// position of the box's (centre x, floor y, centre z) when the model is not centred on the root.
// opts: {res: atlas size (2048), satin: vinyl roughness floor (.34, 0 = same as paint)}.
export function applyLivery(material,livery,size=[4.6,1.95,1.3],offset=null,opts={}){
 const mats=(Array.isArray(material)?material:[material]).filter(Boolean)
 if(!mats.length)return
 const sts=mats.map(m=>LVS.get(m)||install(m))
 const atlas=sts[0].atlas||{canvas:null,texture:null,key:'',users:new Set()}
 for(const st of sts){
  if(st.atlas&&st.atlas!==atlas){st.atlas.users.delete(st);if(!st.atlas.users.size)st.atlas.texture?.dispose()}
  st.atlas=atlas;atlas.users.add(st)
  const u=st.u
  u.lvSize.value.set(size[0],size[1],size[2])
  u.lvMarg.value.set(size[0]*MARG[0],size[1]*MARG[1],size[2]*MARG[2])
  if(offset)u.lvOff.value.set(offset[0],offset[1],offset[2])
  if(opts.satin!=null)u.lvSatin.value=opts.satin
 }
 const on=!!livery?.layers?.some(l=>!l.hidden)
 if(!on){for(const st of sts)st.u.lvOn.value=0;return}
 const res=opts.res||2048,key=JSON.stringify([livery.layers,size,res])
 if(!atlas.canvas||atlas.canvas.width!==res){atlas.texture?.dispose();atlas.canvas=document.createElement('canvas');atlas.canvas.width=atlas.canvas.height=res;atlas.texture=atlasTexture(atlas.canvas);atlas.key=''}
 if(key!==atlas.key){
  atlas.key=key;paintAtlas(atlas.canvas.getContext('2d'),livery,size,res);atlas.texture.needsUpdate=true
  if(needsFonts(livery)){const snap=clone(livery);whenFonts(()=>{if(atlas.key===key){paintAtlas(atlas.canvas.getContext('2d'),snap,size,res);atlas.texture.needsUpdate=true}})}
 }
 for(const st of sts){st.u.lvMap.value=atlas.texture;st.u.lvOn.value=1}
}
const rootCache=new WeakMap(),_inv=new T.Matrix4()
// Pass the group that rigidly carries the body (the sprung body group, so vinyl rides with roll/pitch).
export function updateLivery(carRoot){
 if(!carRoot)return
 carRoot.updateWorldMatrix(true,false);_inv.copy(carRoot.matrixWorld).invert()
 let rec=rootCache.get(carRoot)
 if(!rec||rec.v!==regVersion){
  const mats=new Set()
  carRoot.traverse(o=>{const m=o.material;if(!m)return;for(const x of Array.isArray(m)?m:[m])if(LVS.has(x))mats.add(x)})
  rec={v:regVersion,mats:[...mats]};rootCache.set(carRoot,rec)
 }
 for(const m of rec.mats){const st=LVS.get(m);st.root=carRoot;st.u.lvCarInv.value.copy(_inv)}
}
export function removeLivery(material){const st=material&&LVS.get(material);if(!st)return;st.u.lvOn.value=0;st.u.lvMap.value=EMPTY
 if(st.atlas){st.atlas.users.delete(st);if(!st.atlas.users.size)st.atlas.texture?.dispose();st.atlas=null}}

// ---------------------------------------------------------------- cost
export function layerPrice(l,owned){
 if(isText(l))return TEXT_PRICE
 const d=DECAL.get(l.decal);if(!d)return 0
 if(owned?.has?.(d.id))return 0
 return d.number?NUMBER_PRICE:d.price
}
// RT cost of going from oldLivery to newLivery: each new graphic layer is charged (text 150,
// numbers 120, decals their price; decals in `owned` are free). Moving, recolouring, resizing,
// re-ordering, hiding or retyping existing layers is free; removing refunds nothing.
export function liveryCost(oldLivery,newLivery,owned){
 const before=new Map((oldLivery?.layers||[]).map(l=>[l.id,l]))
 let cost=0
 for(const l of newLivery?.layers||[]){const p=before.get(l.id);if(p&&(p.decal||null)===(l.decal||null)&&isText(p)===isText(l))continue;cost+=layerPrice(l,owned)}
 return cost
}

// ---------------------------------------------------------------- presets
const P=(decal,o)=>({decal,...o}),TX=(value,o,t={})=>({text:{value,font:'Race',weight:900,italic:true,...t},...o})
const preset=(id,name,desc,layers)=>({id,name,desc,livery:{version:1,layers:layers.map((l,i)=>makeLayer({...l,id:id+'-'+i}))}})
export const LIVERY_PRESETS=[
 preset('lemans','Le Mans Heritage','Twin stripes nose to tail, door roundels',[
  P('lemans',{view:'top',x:.5,y:.5,scale:1.04,sy:.46,color:'#f4f4f4',color2:'#ff2a2a'}),
  P('pinstripe',{view:'side',x:.53,y:.19,scale:.78,sy:1.4,color:'#f4f4f4',color2:'#ff2a2a'}),
  P('num-roundel',{view:'side',x:.47,y:.43,scale:.13,color:'#111216',color2:'#f4f4f4',text:{value:'9'}}),
  P('sp-redline',{view:'side',x:.8,y:.5,scale:.17,color:'#f4f4f4',color2:'#ff2a2a'}),
  P('num-roundel',{view:'top',x:.2,y:.5,scale:.12,rot:90,color:'#111216',color2:'#f4f4f4',text:{value:'9'}})
 ]),
 preset('endurance','Twin-Band Endurance','Teal and signal-yellow bands, 70s endurance style',[
  P('center-stripe',{view:'top',x:.5,y:.5,scale:1.04,sy:2.2,color:'#ffb21f',color2:'#0e6e74'}),
  P('swoosh',{view:'side',x:.5,y:.36,scale:.9,sy:.8,color:'#0e8a8a',color2:'#ffb21f'}),
  P('rally',{view:'side',x:.55,y:.16,scale:.72,sy:.9,color:'#0e8a8a',color2:'#ffb21f'}),
  P('num-panel',{view:'side',x:.46,y:.47,scale:.12,color:'#111216',color2:'#f4f4f4',text:{value:'21'}}),
  P('sp-apex',{view:'side',x:.2,y:.52,scale:.13,color:'#f4f4f4',color2:'#ffb21f'}),
  P('sp-meridian',{view:'side',x:.79,y:.53,scale:.13,color:'#f4f4f4',color2:'#ffb21f'})
 ]),
 preset('drift','Drift Splash','Paint splash, tribal sweep and energy sponsor',[
  P('splash',{view:'side',x:.74,y:.45,scale:.36,rot:-8,color:'#ff2d7a',color2:'#111216'}),
  P('splatter',{view:'side',x:.42,y:.36,scale:.5,color:'#16c2d5',color2:'#111216'}),
  P('tribal-sweep',{view:'side',x:.52,y:.25,scale:.86,sy:.75,color:'#111216',color2:'#111216'}),
  P('sp-volta',{view:'side',x:.43,y:.5,scale:.2,color:'#c6ff1a',color2:'#111216'}),
  P('splash',{view:'top',x:.2,y:.5,scale:.3,rot:12,color:'#16c2d5',color2:'#111216'}),
  P('num-bold',{view:'side',x:.2,y:.5,scale:.09,color:'#ff2d7a',color2:'#111216',text:{value:'77'}}),
  TX('ZERO GRIP',{view:'top',x:.85,y:.5,scale:.2,rot:-90,color:'#f4f4f4',color2:'#111216'})
 ]),
 preset('timeattack','Time Attack Kit','Full sponsor package with checker fade',[
  P('checker-fade',{view:'side',x:.84,y:.36,scale:.3,flipX:true,color:'#111216',color2:'#111216'}),
  P('taper',{view:'side',x:.5,y:.2,scale:.86,sy:1.2,color:'#ff2a2a',color2:'#111216'}),
  P('sp-nine',{view:'side',x:.47,y:.49,scale:.2,color:'#111216',color2:'#ff2a2a'}),
  P('sp-kestrel',{view:'side',x:.2,y:.53,scale:.12,color:'#111216',color2:'#ff2a2a'}),
  P('sp-torque',{view:'side',x:.47,y:.265,scale:.13,color:'#111216',color2:'#ff2a2a'}),
  P('sp-meridian',{view:'side',x:.79,y:.55,scale:.12,color:'#111216',color2:'#ff2a2a'}),
  P('sp-gridline',{view:'top',x:.18,y:.5,scale:.24,rot:90,color:'#f4f4f4',color2:'#ff2a2a'}),
  P('pixel-fade',{view:'top',x:.9,y:.5,scale:.22,sy:1.6,flipX:true,color:'#111216',color2:'#ff2a2a'})
 ]),
 preset('hotrod','Hot Rod Flames','Classic licks off the front arches and hood',[
  P('flames',{view:'side',x:.37,y:.42,scale:.6,color:'#ffb000',color2:'#d0120f'}),
  P('flames',{view:'top',x:.24,y:.3,scale:.42,mirror:true,color:'#ffb000',color2:'#d0120f'}),
  P('pinstripe',{view:'side',x:.62,y:.58,scale:.55,sy:.8,color:'#d0120f',color2:'#ffb000'})
 ]),
 preset('pinstripe','Minimal Pinstripe','Fine beltline coachline and a discreet mark',[
  P('pinstripe',{view:'side',x:.53,y:.57,scale:.82,sy:.7,color:'#f4f4f4',color2:'#ff2a2a'}),
  P('pinstripe',{view:'top',x:.52,y:.31,scale:.84,sy:.7,mirror:true,color:'#f4f4f4',color2:'#ff2a2a'}),
  TX('RN9',{view:'side',x:.87,y:.55,scale:.05,color:'#f4f4f4',color2:'#111216'},{font:'Digits',italic:false,weight:700})
 ]),
 preset('neon','Neon Circuit','Cyber circuit traces with hex fade',[
  P('circuit',{view:'side',x:.32,y:.4,scale:.42,color:'#16c2d5',color2:'#16c2d5'}),
  P('hex-fade',{view:'side',x:.82,y:.4,scale:.28,flipX:true,color:'#ff2d7a',color2:'#ff2d7a'}),
  P('speedlines',{view:'side',x:.6,y:.22,scale:.5,color:'#16c2d5',color2:'#16c2d5'}),
  P('circuit',{view:'top',x:.24,y:.5,scale:.34,rot:0,mirror:true,color:'#16c2d5',color2:'#16c2d5'}),
  TX('NEON',{view:'side',x:.47,y:.5,scale:.16,color:'#ff2d7a',color2:'#111216'})
 ]),
 preset('gtchampion','GT Champion','Tri-band with laurel and number board',[
  P('tri-band',{view:'side',x:.53,y:.34,scale:.86,sy:1.7,color:'#0a2a6b',color2:'#f4f4f4'}),
  P('tri-band',{view:'top',x:.5,y:.5,scale:1.04,sy:2.4,color:'#0a2a6b',color2:'#f4f4f4'}),
  P('laurel',{view:'side',x:.8,y:.55,scale:.1,color:'#b08d57',color2:'#b08d57'}),
  P('num-slant',{view:'side',x:.47,y:.48,scale:.14,color:'#f4f4f4',color2:'#c8102e',text:{value:'1'}}),
  P('sp-vanta',{view:'side',x:.2,y:.52,scale:.13,color:'#f4f4f4',color2:'#8a919c'})
 ])
]
export function presetLivery(id){const p=LIVERY_PRESETS.find(p=>p.id===id);if(!p)return null;const l=clone(p.livery);for(const x of l.layers)x.id=uid();return l}

// ---------------------------------------------------------------- car measurement / silhouettes
const skipMesh=o=>!o.isMesh||!o.visible||!o.geometry?.attributes?.position||o.material?.isMeshBasicMaterial||o.material?.isSpriteMaterial||o.material?.isShadowMaterial
// Box of the visible car in the root's space -> {size:[L,W,H], offset:[centre x, floor y, centre z]}.
export function measureCar(root){
 root.updateMatrixWorld(true)
 const inv=root.matrixWorld.clone().invert(),box=new T.Box3(),b=new T.Box3(),m=new T.Matrix4()
 root.traverse(o=>{if(skipMesh(o))return;o.geometry.boundingBox||o.geometry.computeBoundingBox();b.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv,o.matrixWorld));box.union(b)})
 if(box.isEmpty())return{size:[4.6,1.95,1.3],offset:[0,0,0]}
 return{size:[box.max.z-box.min.z,box.max.x-box.min.x,box.max.y-box.min.y],offset:[(box.max.x+box.min.x)/2,box.min.y,(box.max.z+box.min.z)/2]}
}
const GLASS=/glass|glazing|window|windscreen|windshield/i,WHEEL=/tyre|tire|rim|wheel|rotor|caliper|brake/i
// Rasterises the car into the three editor views: a soft "clay" render per view, the outer
// outline and the areas that actually receive vinyl (paint material, facing the view).
// paint: material, array/Set of materials, or predicate(material) for the vinyl-receiving paint.
export function silhouetteFromObject(root,{paint=null,res=150}={}){
 const{size,offset}=measureCar(root),[L,Wd,H]=size
 const isPaint=typeof paint==='function'?paint:paint?(m=>(paint instanceof Set?paint.has(m):Array.isArray(paint)?paint.includes(m):paint===m)):(m=>LVS.has(m))
 const faces={}
 for(const face of['left','right','top']){const fr=faceRect(face,size),cols=Math.ceil((fr.A+2*fr.mA)*res),rows=Math.ceil((fr.B+2*fr.mB)*res);faces[face]={fr,cols,rows,depth:new Float32Array(cols*rows).fill(1e9),cat:new Uint8Array(cols*rows),lit:new Float32Array(cols*rows),face:new Float32Array(cols*rows)}}
 const inv=root.matrixWorld.clone().invert(),M=new T.Matrix4(),v=new T.Vector3()
 const lightDir={left:[-.62,.7,-.35],right:[.62,.7,-.35],top:[-.3,.85,-.42]}
 for(const k in lightDir){const d=lightDir[k],n=Math.hypot(...d);lightDir[k]=d.map(x=>x/n)}
 root.traverse(o=>{
  if(skipMesh(o))return
  const mat=Array.isArray(o.material)?o.material[0]:o.material
  let anc=o,wheel=false;while(anc&&anc!==root){if(/^wheel_|^caliper_/i.test(anc.name))wheel=true;anc=anc.parent}
  const cat=isPaint(mat)?1:GLASS.test(mat?.name||'')&&!/lamp|light|led/i.test(mat?.name||'')?2:(wheel||WHEEL.test(mat?.name||''))?3:4
  M.multiplyMatrices(inv,o.matrixWorld)
  const pos=o.geometry.attributes.position,idx=o.geometry.index,n=pos.count,P=new Float32Array(n*3)
  for(let i=0;i<n;i++){v.fromBufferAttribute(pos,i).applyMatrix4(M);P[i*3]=v.x-offset[0];P[i*3+1]=v.y-offset[1];P[i*3+2]=v.z-offset[2]}
  const tri=idx?idx.count/3:n/3,ia=idx?idx.array:null
  for(let t=0;t<tri;t++){
   const i0=ia?ia[t*3]:t*3,i1=ia?ia[t*3+1]:t*3+1,i2=ia?ia[t*3+2]:t*3+2
   const ax=P[i0*3],ay=P[i0*3+1],az=P[i0*3+2],bx=P[i1*3],by=P[i1*3+1],bz=P[i1*3+2],cx=P[i2*3],cy=P[i2*3+1],cz=P[i2*3+2]
   let nx=(by-ay)*(cz-az)-(bz-az)*(cy-ay),ny=(bz-az)*(cx-ax)-(bx-ax)*(cz-az),nz=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
   const nl=Math.hypot(nx,ny,nz);if(nl<1e-12)continue;nx/=nl;ny/=nl;nz/=nl
   for(const face in faces){
    const F=faces[face],fr=F.fr
    // face coords (a,b) in metres + depth toward the viewer
    const pa=face==='right'?[L/2-az,L/2-bz,L/2-cz]:[az+L/2,bz+L/2,cz+L/2]
    const pb=face==='top'?[Wd/2-ax,Wd/2-bx,Wd/2-cx]:[H-ay,H-by,H-cy]
    const pd=face==='left'?[ax,bx,cx]:face==='right'?[-ax,-bx,-cx]:[-ay,-by,-cy]
    const toward=face==='left'?-nx:face==='right'?nx:ny,facing=Math.abs(toward),sg=toward<0?-1:1
    const ld=lightDir[face],lit=Math.max(0,(nx*ld[0]+ny*ld[1]+nz*ld[2])*sg)
    const X=pa.map(a=>(a+fr.mA)*res-.5),Y=pb.map(b=>(b+fr.mB)*res-.5)
    const x0=Math.max(0,Math.ceil(Math.min(...X))),x1=Math.min(F.cols-1,Math.floor(Math.max(...X))),y0=Math.max(0,Math.ceil(Math.min(...Y))),y1=Math.min(F.rows-1,Math.floor(Math.max(...Y)))
    const den=(Y[1]-Y[2])*(X[0]-X[2])+(X[2]-X[1])*(Y[0]-Y[2])
    let hit=false
    const put=(i,d)=>{if(d<F.depth[i]){F.depth[i]=d;F.cat[i]=cat;F.lit[i]=lit;F.face[i]=facing}}
    if(Math.abs(den)>1e-9)for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
     const w0=((Y[1]-Y[2])*(x-X[2])+(X[2]-X[1])*(y-Y[2]))/den,w1=((Y[2]-Y[0])*(x-X[2])+(X[0]-X[2])*(y-Y[2]))/den,w2=1-w0-w1
     if(w0<-1e-6||w1<-1e-6||w2<-1e-6)continue
     hit=true;put(y*F.cols+x,w0*pd[0]+w1*pd[1]+w2*pd[2])
    }
    if(!hit){const x=Math.round((X[0]+X[1]+X[2])/3),y=Math.round((Y[0]+Y[1]+Y[2])/3);if(x>=0&&y>=0&&x<F.cols&&y<F.rows)put(y*F.cols+x,(pd[0]+pd[1]+pd[2])/3)}
   }
  }
 })
 const out={size,offset,res,images:{},shade:{},outline:{},paint:{}}
 const base={1:[150,156,165],2:[34,44,58],3:[22,23,26],4:[62,66,72]}
 for(const face in faces){
  const F=faces[face],c=document.createElement('canvas');c.width=F.cols;c.height=F.rows
  const c2=document.createElement('canvas');c2.width=F.cols;c2.height=F.rows
  const g=c.getContext('2d'),img=g.createImageData(F.cols,F.rows),d=img.data,g2=c2.getContext('2d'),img2=g2.createImageData(F.cols,F.rows),d2=img2.data
  for(let y=0;y<F.rows;y++)for(let x=0;x<F.cols;x++){
   const i=y*F.cols+x,k=F.cat[i];d2[i*4]=d2[i*4+1]=d2[i*4+2]=d2[i*4+3]=255;if(!k)continue
   // depth discontinuities read as panel and silhouette lines
   const dz=Math.max(x>0&&F.cat[i-1]?Math.abs(F.depth[i-1]-F.depth[i]):0,y>0&&F.cat[i-F.cols]?Math.abs(F.depth[i-F.cols]-F.depth[i]):0,x<F.cols-1&&F.cat[i+1]?Math.abs(F.depth[i+1]-F.depth[i]):0)
   const edge=dz>.03?.5:1,b=base[k]
   // paint stays flat in the clay image; its light and panel lines live in the shade image,
   // which the editor multiplies over the paint *and* the vinyl so graphics follow the body form
   const s=k===1?1:(k===2?.6+.9*F.lit[i]:.34+.8*F.lit[i])*edge
   d[i*4]=b[0]*s;d[i*4+1]=b[1]*s;d[i*4+2]=b[2]*s;d[i*4+3]=255
   if(k===1){const v=255*Math.min(1,(.46+.66*F.lit[i])*edge);d2[i*4]=d2[i*4+1]=d2[i*4+2]=v}
  }
  g2.putImageData(img2,0,0);out.shade[face]=c2
  g.putImageData(img,0,0);out.images[face]=c
  const toM=pts=>pts.map(([x,y])=>[(x+.5)/res-F.fr.mA,(y+.5)/res-F.fr.mB])
  out.outline[face]=contours(F.cat,F.cols,F.rows,v=>v>0).map(toM)
  out.paint[face]=contours(F.cat.map((k,i)=>k===1&&F.face[i]>.3?1:0),F.cols,F.rows,v=>v>0).map(toM)
 }
 // Spec-format outlines in car metres: side [[z,y]], top [[z,x]].
 out.side=out.outline.left.map(p=>p.map(([a,b])=>[a-L/2,H-b]));out.top=out.outline.top.map(p=>p.map(([a,b])=>[a-L/2,Wd/2-b]))
 return out
}
// Marching squares -> closed loops (grid units), simplified.
function contours(grid,cols,rows,on){
 const val=(x,y)=>x<0||y<0||x>=cols||y>=rows?0:on(grid[y*cols+x])?1:0
 const segs=new Map(),add=(a,b)=>{(segs.get(a)||segs.set(a,[]).get(a)).push(b);(segs.get(b)||segs.set(b,[]).get(b)).push(a)}
 const E=(x,y,h)=>(h?'h':'v')+x+','+y // h: edge (x,y)-(x+1,y); v: edge (x,y)-(x,y+1)
 for(let y=-1;y<rows;y++)for(let x=-1;x<cols;x++){
  const a=val(x,y),b=val(x+1,y),c=val(x+1,y+1),d=val(x,y+1),k=a|b<<1|c<<2|d<<3
  if(k===0||k===15)continue
  const top=E(x,y,1),right=E(x+1,y,0),bottom=E(x,y+1,1),left=E(x,y,0)
  const pairs={1:[[left,top]],2:[[top,right]],3:[[left,right]],4:[[right,bottom]],5:[[left,top],[right,bottom]],6:[[top,bottom]],7:[[left,bottom]],8:[[bottom,left]],9:[[top,bottom]],10:[[top,right],[bottom,left]],11:[[right,bottom]],12:[[right,left]],13:[[top,right]],14:[[left,top]]}[k]
  for(const[p,q]of pairs)add(p,q)
 }
 const pt=e=>{const h=e[0]==='h',[x,y]=e.slice(1).split(',').map(Number);return h?[x+.5,y]:[x,y+.5]}
 const seen=new Set(),loops=[]
 for(const start of segs.keys()){
  if(seen.has(start))continue
  const loop=[];let cur=start,prev=null
  while(cur&&!seen.has(cur)){seen.add(cur);loop.push(pt(cur));const nb=segs.get(cur);const nx=nb.find(n=>n!==prev&&!seen.has(n));prev=cur;cur=nx}
  if(loop.length>8)loops.push(simplify(loop,.45))
 }
 return loops
}
function simplify(p,eps){
 if(p.length<4)return p
 const keep=new Uint8Array(p.length);keep[0]=keep[p.length-1]=1
 const st=[[0,p.length-1]]
 while(st.length){const[a,b]=st.pop();let md=0,mi=-1;const[ax,ay]=p[a],[bx,by]=p[b],dx=bx-ax,dy=by-ay,l=Math.hypot(dx,dy)||1
  for(let i=a+1;i<b;i++){const d=Math.abs((p[i][0]-ax)*dy-(p[i][1]-ay)*dx)/l;if(d>md){md=d;mi=i}}
  if(md>eps){keep[mi]=1;st.push([a,mi],[mi,b])}}
 return p.filter((_,i)=>keep[i])
}

// ---------------------------------------------------------------- editor
const ICON={
 undo:'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 010 11H11',redo:'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 000 11H13',
 eye:'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 9.2a2.8 2.8 0 100 5.6 2.8 2.8 0 000-5.6z',
 eyeoff:'M3 3l18 18M10.6 5.6c.5-.1.9-.1 1.4-.1 6.4 0 10 6.5 10 6.5a17 17 0 01-2.7 3.5M6.4 6.4C3.6 8.1 2 12 2 12s3.6 6.5 10 6.5c1.6 0 3-.4 4.2-1',
 up:'M12 19V5M6 11l6-6 6 6',down:'M12 5v14M6 13l6 6 6-6',copy:'M9 9h11v11H9zM5 15H4V4h11v1',trash:'M4 7h16M10 11v6M14 11v6M9 7V4h6v3M6 7l1 13h10l1-13',
 flipx:'M12 3v18M9 7L3 12l6 5zM15 7l6 5-6 5z',flipy:'M3 12h18M7 9l5-6 5 6zM7 15l5 6 5-6z',both:'M12 2v20M3 7h6v10H3zM15 7h6v10h-6z',
 center:'M12 2v5M12 17v5M2 12h5M17 12h5M12 9a3 3 0 110 6 3 3 0 010-6z',fit:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',plus:'M12 5v14M5 12h14',minus:'M5 12h14',
 save:'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',load:'M12 4v11M7 10l5 5 5-5M4 20h16',check:'M5 12l5 5L20 7',lock:'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3',
 text:'M5 7V5h14v2M12 5v14M9 19h6',close:'M6 6l12 12M18 6L6 18'
}
const ico=n=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`
const PALETTE=['#f4f4f4','#c9ccd2','#7b818a','#2b2f36','#111216','#e9e2d0','#ff2a2a','#c8102e','#8a1538','#ff6a1a','#ffb000','#ffd21f',
 '#c6ff1a','#2bd66b','#0e8a8a','#16c2d5','#1f6bff','#0a2a6b','#6b2bff','#ff2d7a','#b08d57','#d9a39a','#5a3a22','#3d4a2a']
const FACE_NAME={left:'LEFT SIDE',right:'RIGHT SIDE',top:'TOP'}
const MAX_LAYERS=64
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
function normLivery(l){
 const out={version:1,layers:[]}
 for(const x of l?.layers||[]){if(!x||(!x.decal&&!x.text))continue;if(x.decal&&!DECAL.has(x.decal))continue;out.layers.push(makeLayer({...x,id:x.id||uid()}))}
 return out
}
const layerName=l=>isText(l)?`“${l.text.value||'TEXT'}”`:(DECAL.get(l.decal)?.name||'Decal')+(DECAL.get(l.decal)?.number?` ${l.text?.value??9}`:'')
const placeName=l=>l.view==='top'?(l.mirror?'TOP · MIRRORED':'TOP'):mirrored(l)?'BOTH SIDES':l.view==='right'?'RIGHT SIDE':'LEFT SIDE'

// Generic coupe outlines (face metres) for when the caller has no silhouette.
function defaultShapes(size){
 const[L,W,H]=size,S=(pts,A,B,fy)=>pts.map(([a,b])=>[a*A,fy?(1-b)*B:b*B])
 const side=S([[0,.3],[.004,.46],[.03,.54],[.13,.6],[.3,.66],[.37,.69],[.52,.97],[.6,1],[.7,.96],[.83,.74],[.95,.71],[1,.63],[1,.36],[.975,.2],[.9,.18],[.88,.31],[.84,.38],[.79,.4],[.74,.38],[.7,.31],[.68,.17],[.3,.17],[.28,.31],[.24,.38],[.19,.4],[.14,.38],[.1,.31],[.08,.18],[.02,.18]],L,H,true)
 const glass=S([[.4,.72],[.53,.93],[.64,.94],[.73,.89],[.79,.73]],L,H,true)
 const top=S([[0,.15],[.02,.06],[.12,.02],[.3,.0],[.88,.0],[.97,.05],[1,.15],[1,.85],[.97,.95],[.88,1],[.3,1],[.12,.98],[.02,.94],[0,.85]],L,W,false)
 const tglass=[S([[.34,.12],[.45,.14],[.45,.86],[.34,.88]],L,W,false),S([[.66,.14],[.8,.18],[.8,.82],[.66,.86]],L,W,false)]
 const wheels=[[.19*L,H-H*.24,H*.245],[.79*L,H-H*.24,H*.245]]
 return{left:{outline:[side],paint:[side,glass],glass:[glass],wheels},right:{outline:[side.map(([a,b])=>[L-a,b])],paint:[side.map(([a,b])=>[L-a,b]),glass.map(([a,b])=>[L-a,b])],glass:[glass.map(([a,b])=>[L-a,b])],wheels:wheels.map(([a,b,r])=>[L-a,b,r])},top:{outline:[top],paint:[top,...tglass],glass:tglass,wheels:[]}}
}
// Normalises a silhouette ({side,top} spec polylines or silhouetteFromObject output) to face metres.
function faceShapes(sil,size){
 const[L,W,H]=size,def=defaultShapes(size)
 if(!sil)return def
 const many=p=>!p?[]:typeof p[0]?.[0]==='number'?[p]:p
 const out={}
 for(const face of['left','right','top']){
  let outline,paint
  if(sil.outline?.[face]){outline=sil.outline[face];paint=sil.paint?.[face]?.length?sil.paint[face]:outline}
  else{
   const src=face==='top'?many(sil.top):many(sil.side)
   if(!src.length){out[face]=def[face];continue}
   outline=src.map(p=>p.map(([z,v])=>face==='top'?[z+L/2,W/2-v]:face==='right'?[L/2-z,H-v]:[z+L/2,H-v]))
   paint=outline
  }
  out[face]={outline,paint,glass:[],wheels:[],image:sil.images?.[face]||null,shade:sil.shade?.[face]||null}
 }
 return out
}
function pathOf(polys){const p=new Path2D();for(const poly of polys){poly.forEach(([a,b],i)=>i?p.lineTo(a,b):p.moveTo(a,b));p.closePath()}return p}

// Draws a face of a livery into ctx (already scaled to CSS px). map: {s, ox, oy}.
function drawFace(g,lc,dpr,cw,ch,livery,size,face,shapes,map,o={}){
 const fr=faceRect(face,size),sh=shapes[face],{s,ox,oy}=map
 const M=()=>g.setTransform(dpr*s,0,0,dpr*s,dpr*ox,dpr*oy),P=()=>g.setTransform(dpr,0,0,dpr,0,0)
 sh.pOutline??=pathOf(sh.outline);sh.pPaint??=pathOf(sh.paint);sh.pGlass??=pathOf(sh.glass||[])
 // car
 M()
 if(sh.image){g.save();g.clip(sh.pOutline,'nonzero');g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(sh.image,-fr.mA,-fr.mB,fr.A+2*fr.mA,fr.B+2*fr.mB);g.restore()}
 else{
  const gr=g.createLinearGradient(0,0,0,fr.B);gr.addColorStop(0,'#9aa0a8');gr.addColorStop(.55,'#7d838c');gr.addColorStop(1,'#4b5057')
  g.fillStyle=gr;g.fill(sh.pOutline,'evenodd');g.fillStyle='rgba(20,26,36,.9)';g.fill(sh.pGlass)
  for(const[a,b,r]of sh.wheels||[]){g.fillStyle='#121316';g.beginPath();g.arc(a,b,r,0,TAU);g.fill();g.strokeStyle='#5b616a';g.lineWidth=r*.12;g.beginPath();g.arc(a,b,r*.62,0,TAU);g.stroke()}
 }
 // layers into the scratch canvas, then composited: full strength on vinyl-receiving paint, faint elsewhere
 const lg=lc.getContext('2d');lg.setTransform(1,0,0,1,0,0);lg.clearRect(0,0,lc.width,lc.height)
 lg.setTransform(dpr*s,0,0,dpr*s,dpr*ox,dpr*oy)
 for(const l of livery.layers)if(!l.hidden)for(const inst of instances(l,face))drawInstance(lg,inst,size,fr)
 g.save();M();g.clip(sh.pPaint,'evenodd');g.setTransform(1,0,0,1,0,0);g.drawImage(lc,0,0)
 if(sh.shade){M();g.globalCompositeOperation='multiply';g.drawImage(sh.shade,-fr.mA,-fr.mB,fr.A+2*fr.mA,fr.B+2*fr.mB);g.globalCompositeOperation='source-over'}
 g.restore()
 if(o.ghost!==0){g.save();M();const outside=new Path2D();outside.rect(-fr.mA*4,-fr.mB*8,fr.A*2,fr.B*10);outside.addPath(sh.pPaint);g.clip(outside,'evenodd');g.globalAlpha=o.ghost??.26;g.setTransform(1,0,0,1,0,0);g.drawImage(lc,0,0);g.restore()}
 M();g.lineJoin='round';g.strokeStyle=o.line||'rgba(255,255,255,.28)';g.lineWidth=1/s;g.stroke(sh.pOutline)
 P()
}

export function mountLiveryEditor(container,opts={}){
 let size=opts.size||[4.6,1.95,1.3]
 let shapes=faceShapes(opts.silhouette,size)
 const owned=opts.owned instanceof Set?opts.owned:new Set(opts.owned||[])
 const saved=opts.savedDesigns||[]
 let liv=normLivery(opts.livery),baseline=clone(liv)
 let face='left',sel=null,zoom=1,panX=0,panY=0,cat='All',ctarget='color',tab='decals'
 const hist=[JSON.stringify(liv)];let hpos=0
 const textDraft={value:'REDLINE',font:'Race',weight:900,italic:true,outline:0}
 let dead=false
 const root=document.createElement('div');root.className='lv-editor';root.tabIndex=0
 const done=opts.onClose||opts.onApply
 root.innerHTML=`
 <header class="lv-head">
  <div class="lv-brand"><span>LIVERY STUDIO</span><b>VINYL EDITOR</b></div>
  <nav class="lv-faces">${['left','right','top'].map(f=>`<button data-face="${f}">${FACE_NAME[f]}<i></i></button>`).join('')}</nav>
  <div class="lv-headtools">
   <button class="lv-ib" data-act="undo" title="Undo (Ctrl+Z)">${ico('undo')}</button><button class="lv-ib" data-act="redo" title="Redo (Ctrl+Shift+Z)">${ico('redo')}</button>
   <div class="lv-cost"><span>DESIGN COST</span><b>RT 0</b></div>
   ${done?`<button class="lv-btn lv-primary" data-act="done">${opts.onApply?'APPLY':'DONE'}</button>`:''}
  </div>
 </header>
 <aside class="lv-lib lv-panel">
  <nav class="lv-tabs">${['decals','text','presets','saved'].map(t=>`<button data-tab="${t}">${t.toUpperCase()}</button>`).join('')}</nav>
  <div class="lv-pane" data-pane="decals"><div class="lv-cats"></div><div class="lv-grid"></div></div>
  <div class="lv-pane" data-pane="text">
   <h4>ADD LETTERING</h4>
   <input class="lv-input lv-tdraft" maxlength="24" spellcheck="false">
   <div class="lv-label">TYPEFACE</div><div class="lv-seg lv-tfont">${['Race','Digits','Sans'].map(f=>`<button data-font="${f}" style="font-family:${FONTS[f].replace(/"/g,"'")}">${f.toUpperCase()}</button>`).join('')}</div>
   <div class="lv-label">WEIGHT</div><div class="lv-seg lv-tweight">${[[500,'REGULAR'],[700,'BOLD'],[900,'BLACK']].map(([w,n])=>`<button data-w="${w}">${n}</button>`).join('')}</div>
   <div class="lv-seg lv-ttog"><button data-t="italic">ITALIC</button><button data-t="outline">OUTLINE</button></div>
   <canvas class="lv-tprev"></canvas>
   <button class="lv-btn lv-primary lv-wide" data-act="addtext">${ico('plus')}ADD TEXT <em>RT ${TEXT_PRICE}</em></button>
  </div>
  <div class="lv-pane" data-pane="presets"><div class="lv-cards"></div></div>
  <div class="lv-pane" data-pane="saved">
   <h4>SAVE CURRENT DESIGN</h4>
   <div class="lv-saverow"><input class="lv-input lv-sname" maxlength="22" placeholder="DESIGN NAME" spellcheck="false"><button class="lv-btn lv-primary" data-act="save">${ico('save')}SAVE</button></div>
   <div class="lv-slots"></div>
  </div>
 </aside>
 <main class="lv-stage lv-panel">
  <canvas class="lv-canvas"></canvas>
  <div class="lv-stagebar"><span class="lv-facelabel"></span><span class="lv-dims"></span></div>
  <div class="lv-stagefoot">
   <div class="lv-hint"><b>DRAG</b> move <b>CORNERS</b> scale <b>KNOB</b> rotate <b>EDGES</b> stretch <b>ARROWS</b> nudge <b>R</b> rotate <b>M</b> mirror <b>B</b> both sides <b>DEL</b> remove</div>
   <div class="lv-zoom"><button class="lv-ib" data-act="zoomout" title="Zoom out">${ico('minus')}</button><span class="lv-zv">100%</span><button class="lv-ib" data-act="zoomin" title="Zoom in">${ico('plus')}</button><button class="lv-ib" data-act="fit" title="Fit view">${ico('fit')}</button></div>
  </div>
 </main>
 <aside class="lv-insp lv-panel">
  <section class="lv-layers"><h3>LAYERS<span class="lv-count"></span></h3><ol class="lv-list"></ol></section>
  <section class="lv-props"></section>
 </aside>`
 container.appendChild(root)
 const $=s=>root.querySelector(s),$$=s=>[...root.querySelectorAll(s)]
 const canvas=$('.lv-canvas'),ctx=canvas.getContext('2d'),lc=document.createElement('canvas')
 let dpr=1,cw=1,ch=1,raf=0,previewRaf=0
 const cur=()=>liv.layers.find(l=>l.id===sel)||null

 // ---- history / callbacks
 function preview(){if(previewRaf)return;previewRaf=requestAnimationFrame(()=>{previewRaf=0;if(!dead)opts.onPreview?.(clone(liv))})}
 function changed(){invalidate();preview();refreshCost()}
 function commit(){
  const s=JSON.stringify(liv);if(s===hist[hpos]){refreshList();return}
  hist.length=hpos+1;hist.push(s);if(hist.length>80)hist.shift();hpos=hist.length-1
  refreshList();refreshCost();refreshHead();opts.onPreview?.(clone(liv));opts.onChange?.(clone(liv))
 }
 function restore(i){hpos=i;liv=JSON.parse(hist[i]);if(!cur())sel=null;refreshAll();opts.onPreview?.(clone(liv));opts.onChange?.(clone(liv))}
 const undo=()=>{if(hpos>0)restore(hpos-1)},redo=()=>{if(hpos<hist.length-1)restore(hpos+1)}

 // ---- view mapping
 function fitScale(){const fr=faceRect(face,size);return Math.min((cw-48)/(fr.A+2*fr.mA),(ch-110)/(fr.B+2*fr.mB))}
 function map(){const fr=faceRect(face,size),s=fitScale()*zoom;return{s,ox:cw/2-fr.A/2*s+panX,oy:ch/2-fr.B/2*s+panY-6,fr}}
 function resize(){
  const r=canvas.getBoundingClientRect();dpr=Math.min(2,window.devicePixelRatio||1);cw=Math.max(10,r.width);ch=Math.max(10,r.height)
  canvas.width=Math.round(cw*dpr);canvas.height=Math.round(ch*dpr);lc.width=canvas.width;lc.height=canvas.height;invalidate()
  root.classList.toggle('lv-compact',root.clientWidth<1180);root.classList.toggle('lv-short',root.clientHeight<660)
 }
 const ro=new ResizeObserver(resize);ro.observe(canvas);ro.observe(root)
 function invalidate(){if(!raf&&!dead)raf=requestAnimationFrame(draw)}

 // ---- instance geometry in CSS px
 function geom(inst,m){
  const[bw,bh]=boxOf(inst.l,size),cx=m.ox+inst.ix*m.fr.A*m.s,cy=m.oy+(1-inst.iy)*m.fr.B*m.s,r=inst.rot*DEG
  const c=Math.cos(r),sn=Math.sin(r),hw=bw*m.s/2,hh=bh*m.s/2
  const P=(x,y)=>[cx+x*c-y*sn,cy+x*sn+y*c]
  return{cx,cy,r,c,sn,hw,hh,P,corners:[P(-hw,-hh),P(hw,-hh),P(hw,hh),P(-hw,hh)],edges:[P(0,-hh),P(hw,0),P(0,hh),P(-hw,0)],knob:P(0,-hh-26),top:P(0,-hh)}
 }
 function draw(){
  raf=0;const m=map()
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.setTransform(dpr,0,0,dpr,0,0)
  // blueprint grid in metres
  const step=m.s*.25;ctx.lineWidth=1
  for(let k=Math.floor(-m.ox/step);k*step+m.ox<cw;k++){ctx.strokeStyle=k%4===0?'rgba(255,255,255,.055)':'rgba(255,255,255,.022)';ctx.beginPath();ctx.moveTo(Math.round(m.ox+k*step)+.5,0);ctx.lineTo(Math.round(m.ox+k*step)+.5,ch);ctx.stroke()}
  for(let k=Math.floor(-m.oy/step);k*step+m.oy<ch;k++){ctx.strokeStyle=k%4===0?'rgba(255,255,255,.055)':'rgba(255,255,255,.022)';ctx.beginPath();ctx.moveTo(0,Math.round(m.oy+k*step)+.5);ctx.lineTo(cw,Math.round(m.oy+k*step)+.5);ctx.stroke()}
  // axis ticks: nose / tail markers
  ctx.fillStyle='rgba(255,255,255,.34)';ctx.font="600 10px 'Barlow Condensed',Barlow,system-ui";ctx.textBaseline='middle'
  const ny=m.oy+m.fr.B*m.s+18
  const noseX=face==='right'?m.ox+m.fr.A*m.s:m.ox,tailX=face==='right'?m.ox:m.ox+m.fr.A*m.s
  ctx.textAlign=face==='right'?'right':'left';ctx.fillText('NOSE',noseX,ny);ctx.textAlign=face==='right'?'left':'right';ctx.fillText('TAIL',tailX,ny)
  ctx.fillStyle='rgba(255,255,255,.16)';ctx.fillRect(Math.min(noseX,tailX),ny-11,Math.abs(tailX-noseX),1)
  drawFace(ctx,lc,dpr,cw,ch,liv,size,face,shapes,m)
  // centreline guide on the top view
  if(face==='top'){const y=m.oy+m.fr.B*m.s/2;ctx.setLineDash([4,6]);ctx.strokeStyle=drag?.snapY?'rgba(255,42,42,.9)':'rgba(255,255,255,.12)';ctx.beginPath();ctx.moveTo(m.ox-20,y+.5);ctx.lineTo(m.ox+m.fr.A*m.s+20,y+.5);ctx.stroke();ctx.setLineDash([])}
  // selection
  const l=cur()
  if(l)for(const inst of instances(l,face)){
   const G=geom(inst,m)
   ctx.lineWidth=1.5;ctx.strokeStyle=inst.copy?'rgba(255,255,255,.55)':'#ff2a2a';ctx.setLineDash(inst.copy?[5,4]:[])
   ctx.beginPath();G.corners.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.stroke();ctx.setLineDash([])
   ctx.beginPath();ctx.moveTo(...G.top);ctx.lineTo(...G.knob);ctx.stroke()
   ctx.fillStyle='#0b0d11';ctx.beginPath();ctx.arc(...G.knob,6.5,0,TAU);ctx.fill();ctx.stroke()
   ctx.fillStyle=inst.copy?'rgba(255,255,255,.7)':'#ff2a2a';ctx.beginPath();ctx.arc(...G.knob,2.5,0,TAU);ctx.fill()
   for(const p of G.corners){ctx.fillStyle='#f4f4f4';ctx.fillRect(p[0]-4.5,p[1]-4.5,9,9);ctx.strokeRect(p[0]-4.5,p[1]-4.5,9,9)}
   for(const p of G.edges){ctx.fillStyle='#0b0d11';ctx.beginPath();ctx.arc(p[0],p[1],4,0,TAU);ctx.fill();ctx.stroke()}
  }
  $('.lv-zv').textContent=Math.round(zoom*100)+'%'
 }

 // ---- hit testing
 function boxHit(G,x,y){const[lx,ly]=toLocal(G,x,y);return Math.abs(lx)<=G.hw&&Math.abs(ly)<=G.hh}
 function toLocal(G,x,y){const dx=x-G.cx,dy=y-G.cy;return[dx*G.c+dy*G.sn,-dx*G.sn+dy*G.c]}
 function alphaHit(inst,G,x,y){
  const[lx,ly]=toLocal(G,x,y);if(Math.abs(lx)>G.hw||Math.abs(ly)>G.hh)return false
  const sp=spriteFor(inst.l,Math.max(8,G.hw*2),Math.max(8,G.hh*2))
  if(!sp.mask){ // alpha read back once per sprite, then reused for every hit test
   const W=sp.c.width,H=sp.c.height,k=Math.min(1,96/Math.max(W,H)),mw=Math.max(2,Math.round(W*k)),mh=Math.max(2,Math.round(H*k))
   const t=document.createElement('canvas');t.width=mw;t.height=mh;const tg=t.getContext('2d',{willReadFrequently:true});tg.drawImage(sp.c,0,0,mw,mh)
   const d=tg.getImageData(0,0,mw,mh).data,a=new Uint8Array(mw*mh);for(let i=0;i<a.length;i++)a[i]=d[i*4+3];sp.mask={w:mw,h:mh,a,kx:mw/W,ky:mh/H}
  }
  const m=sp.mask,u=(inst.fx?-lx:lx)/(G.hw*2)+.5,v=(inst.fy?-ly:ly)/(G.hh*2)+.5
  const px=Math.floor((sp.pad+u*sp.sw)*m.kx),py=Math.floor((sp.pad+v*sp.sh)*m.ky),r=Math.max(1,Math.round(5*m.kx*sp.sw/(G.hw*2)))
  for(let yy=Math.max(0,py-r);yy<=Math.min(m.h-1,py+r);yy++)for(let xx=Math.max(0,px-r);xx<=Math.min(m.w-1,px+r);xx++)if(m.a[yy*m.w+xx]>24)return true
  return false
 }
 function pick(x,y,precise=true){
  const m=map()
  const l0=cur()
  if(l0)for(const inst of instances(l0,face)){
   const G=geom(inst,m),near=(p,r=12)=>Math.hypot(p[0]-x,p[1]-y)<r
   if(near(G.knob))return{mode:'rot',inst,G}
   for(let i=0;i<4;i++)if(near(G.corners[i]))return{mode:'scale',inst,G}
   for(let i=0;i<4;i++)if(near(G.edges[i],10))return{mode:i%2?'sx':'sy',inst,G}
  }
  for(let i=liv.layers.length-1;i>=0;i--){const l=liv.layers[i];if(l.hidden)continue;for(const inst of instances(l,face)){const G=geom(inst,m);if(precise?alphaHit(inst,G,x,y):boxHit(G,x,y))return{mode:'move',inst,G}}}
  if(l0)for(const inst of instances(l0,face)){const G=geom(inst,m),[lx,ly]=toLocal(G,x,y);if(Math.abs(lx)<=G.hw&&Math.abs(ly)<=G.hh)return{mode:'move',inst,G}}
  return null
 }

 // ---- pointer interaction
 let drag=null;const pts=new Map()
 const pos=e=>{const r=canvas.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]}
 canvas.addEventListener('pointerdown',e=>{
  root.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);const[x,y]=pos(e);pts.set(e.pointerId,[x,y])
  if(pts.size===2){const[a,b]=[...pts.values()],l=cur();drag={mode:'pinch',d0:Math.hypot(a[0]-b[0],a[1]-b[1]),a0:Math.atan2(b[1]-a[1],b[0]-a[0]),zoom0:zoom,l0:l?clone(l):null,inst:l?instances(l,face)[0]:null};return}
  if(e.button===1||e.button===2||space){drag={mode:'pan',x,y,px:panX,py:panY};return}
  const h=pick(x,y)
  if(h){
   if(h.inst.l.id!==sel){sel=h.inst.l.id;refreshList();refreshProps()}
   drag={...h,x,y,l0:clone(h.inst.l),moved:false}
  }else{if(sel){sel=null;refreshList();refreshProps()}drag={mode:'pan',x,y,px:panX,py:panY}}
  invalidate()
 })
 canvas.addEventListener('pointermove',e=>{
  const[x,y]=pos(e);if(pts.has(e.pointerId))pts.set(e.pointerId,[x,y])
  if(!drag){const h=pick(x,y,false);canvas.style.cursor=!h?'grab':h.mode==='move'?'move':h.mode==='rot'?'alias':h.mode==='sx'?'ew-resize':h.mode==='sy'?'ns-resize':'nwse-resize';return}
  const m=map(),l=cur()
  if(drag.mode==='pan'){panX=drag.px+x-drag.x;panY=drag.py+y-drag.y;canvas.style.cursor='grabbing';invalidate();return}
  if(drag.mode==='pinch'){
   if(pts.size<2)return;const[a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),ang=Math.atan2(b[1]-a[1],b[0]-a[0])
   if(drag.l0&&l){l.scale=clamp(drag.l0.scale*d/drag.d0,.005,3);l.rot=wrapDeg(drag.l0.rot+(drag.inst?.rs||1)*(ang-drag.a0)/DEG);drag.moved=true;changed();syncProps()}
   else{zoom=clamp(drag.zoom0*d/drag.d0,.6,10);invalidate()}
   return
  }
  if(!l)return
  const inst=drag.inst,l0=drag.l0,G=drag.G
  drag.moved=true
  if(drag.mode==='move'){
   let da=(x-drag.x)/m.s/m.fr.A,db=(y-drag.y)/m.s/m.fr.B
   if(e.shiftKey){if(Math.abs(da*m.fr.A)>Math.abs(db*m.fr.B))db=0;else da=0}
   l.x=clamp(l0.x+inst.hs*da,-.3,1.3);l.y=clamp(l0.y-inst.vs*db,-.3,1.3)
   drag.snapY=false
   if(face==='top'&&Math.abs(l.y-.5)*m.fr.B*m.s<7){l.y=.5;drag.snapY=true}
  }else if(drag.mode==='scale'){
   const d0=Math.hypot(drag.x-G.cx,drag.y-G.cy),d=Math.hypot(x-G.cx,y-G.cy);l.scale=clamp(l0.scale*d/Math.max(4,d0),.005,3)
  }else if(drag.mode==='sx'||drag.mode==='sy'){
   const[lx,ly]=toLocal(G,x,y),[sx0,sy0]=toLocal(G,drag.x,drag.y)
   if(drag.mode==='sx')l.sx=clamp((l0.sx??1)*Math.abs(lx)/Math.max(3,Math.abs(sx0)),.05,12);else l.sy=clamp((l0.sy??1)*Math.abs(ly)/Math.max(3,Math.abs(sy0)),.05,12)
  }else if(drag.mode==='rot'){
   let ir=Math.atan2(y-G.cy,x-G.cx)/DEG+90
   if(e.shiftKey)ir=Math.round(ir/15)*15;else for(const t of[-180,-90,0,90,180])if(Math.abs(wrapDeg(ir-t))<3)ir=t
   l.rot=wrapDeg(inst.rs*(ir-inst.off))
  }
  changed();syncProps()
 })
 const end=e=>{pts.delete(e.pointerId);if(!drag)return;if(drag.mode==='pinch'&&pts.size)return;const moved=drag.moved;drag=null;canvas.style.cursor='';invalidate();if(moved)commit()}
 canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end)
 canvas.addEventListener('contextmenu',e=>e.preventDefault())
 canvas.addEventListener('dblclick',e=>{const[x,y]=pos(e);if(!pick(x,y)){zoom=1;panX=panY=0;invalidate()}})
 canvas.addEventListener('wheel',e=>{
  e.preventDefault();const l=cur()
  if(l&&(e.altKey||e.shiftKey)){const k=Math.exp(-e.deltaY*.0015);if(e.altKey)l.scale=clamp(l.scale*k,.005,3);else l.rot=wrapDeg(l.rot+Math.sign(e.deltaY)*5);changed();syncProps();clearTimeout(wheelT);wheelT=setTimeout(commit,350);return}
  const[x,y]=pos(e),z0=zoom;zoom=clamp(zoom*Math.exp(-e.deltaY*.0015),.6,10)
  const m=map(),k=zoom/z0;panX=(panX-(x-cw/2))*k+(x-cw/2);panY=(panY-(y-ch/2))*k+(y-ch/2);void m;invalidate()
 },{passive:false})
 let wheelT=0,space=false
 const wrapDeg=d=>((d+180)%360+360)%360-180

 // ---- keyboard
 const onKey=e=>{
  if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){if(e.key==='Escape')e.target.blur();return}
  const l=cur(),k=e.key,mod=e.ctrlKey||e.metaKey
  if(k===' '){space=e.type==='keydown';e.preventDefault();return}
  if(e.type!=='keydown')return
  if(mod&&(k==='z'||k==='Z')){e.preventDefault();e.shiftKey?redo():undo();return}
  if(mod&&(k==='y'||k==='Y')){e.preventDefault();redo();return}
  if(k==='1'||k==='2'||k==='3'){setFace(['left','right','top'][+k-1]);return}
  if(k==='Escape'){sel=null;refreshAll();return}
  if(!l)return
  const inst=instances(l,face)[0]||{hs:1,vs:1,rs:1}
  const st=e.shiftKey?.02:.002
  let did=true
  if(k==='ArrowLeft')l.x=clamp(l.x-inst.hs*st,-.3,1.3)
  else if(k==='ArrowRight')l.x=clamp(l.x+inst.hs*st,-.3,1.3)
  else if(k==='ArrowUp')l.y=clamp(l.y+inst.vs*st*2,-.3,1.3)
  else if(k==='ArrowDown')l.y=clamp(l.y-inst.vs*st*2,-.3,1.3)
  else if(k==='r'||k==='R')l.rot=wrapDeg(l.rot+inst.rs*(e.shiftKey?-15:15))
  else if(k==='m'&&!mod)l.flipX=!l.flipX
  else if(k==='M'&&!mod)l.flipY=!l.flipY
  else if((k==='b'||k==='B')&&!mod){toggleBoth(l);return}
  else if(k===']')l.scale=clamp(l.scale*1.06,.005,3)
  else if(k==='[')l.scale=clamp(l.scale/1.06,.005,3)
  else if(k==='Delete'||k==='Backspace'){removeLayer(l.id);e.preventDefault();return}
  else if(mod&&(k==='d'||k==='D')){e.preventDefault();duplicate(l.id);return}
  else if(k==='PageUp'){move(l.id,1);return}
  else if(k==='PageDown'){move(l.id,-1);return}
  else did=false
  if(did){e.preventDefault();changed();syncProps();clearTimeout(keyT);keyT=setTimeout(commit,300)}
 }
 let keyT=0
 root.addEventListener('keydown',onKey);root.addEventListener('keyup',onKey)

 // ---- layer operations
 function center(){const m=map(),ix=clamp((cw/2-m.ox)/(m.fr.A*m.s),.05,.95),iy=clamp(1-(ch/2-6-m.oy)/(m.fr.B*m.s),.1,.9);return face==='right'?{x:1-ix,y:iy}:{x:ix,y:iy}}
 function addLayer(o){
  if(liv.layers.length>=MAX_LAYERS){flash('LAYER LIMIT REACHED');return}
  const c=center(),l=makeLayer({view:face==='top'?'top':'side',x:c.x,y:face==='top'?.5:clamp(c.y,.25,.6),...o})
  liv.layers.push(l);sel=l.id;commit();refreshProps();invalidate()
 }
 const DEF_SCALE={Shapes:.1,Stripes:.6,Flames:.5,Racing:.18,Geometric:.24,Sponsors:.2,Numbers:.12,'Tribal & Splash':.3,Patterns:.3}
 function addDecal(id){const d=DECAL.get(id);addLayer({decal:id,scale:DEF_SCALE[d.category]||.15,...(d.number?{text:{value:'9'}}:{}),color:d.c[0],color2:d.c[1]})}
 function addText(){const t={...textDraft,value:(textDraft.value||'TEXT').slice(0,24)},a=layerAspect({text:t});addLayer({text:t,scale:clamp(.2*size[2]*a/size[0]*.5,.02,1),color:'#f4f4f4',color2:'#111216'})}
 function removeLayer(id){liv.layers=liv.layers.filter(l=>l.id!==id);if(sel===id)sel=null;commit();refreshProps();invalidate()}
 function duplicate(id){const i=liv.layers.findIndex(l=>l.id===id);if(i<0||liv.layers.length>=MAX_LAYERS)return;const c={...clone(liv.layers[i]),id:uid()};c.x=clamp(c.x+.02,-.3,1.3);c.y=clamp(c.y-.03,-.3,1.3);liv.layers.splice(i+1,0,c);sel=c.id;commit();refreshProps();invalidate()}
 function move(id,dir){const i=liv.layers.findIndex(l=>l.id===id),j=i+dir;if(i<0||j<0||j>=liv.layers.length)return;const t=liv.layers[i];liv.layers[i]=liv.layers[j];liv.layers[j]=t;commit();invalidate()}
 function toggleBoth(l){
  if(l.view==='top')l.mirror=!l.mirror
  else if(mirrored(l)){ // detach to the face being viewed
   if(face==='right'&&faceOf(l)==='left'){l.view='right';l.rot=-l.rot;if(!lettered(l))l.flipX=!l.flipX}
   else if(face==='left'&&faceOf(l)==='right'){l.view='left';l.rot=-l.rot;if(!lettered(l))l.flipX=!l.flipX}
   else l.view=faceOf(l)
   l.mirror=false
  }else{if(l.view==='left')l.view='side';l.mirror=true}
  commit();refreshProps();invalidate()
 }
 function setFace(f){face=f;zoom=1;panX=panY=0;refreshHead();invalidate()}
 let flashT=0
 function flash(msg){const b=$('.lv-facelabel');b.textContent=msg;b.classList.add('lv-warn');clearTimeout(flashT);flashT=setTimeout(()=>{b.classList.remove('lv-warn');refreshHead()},1600)}

 // ---- thumbnails
 function thumb(cv,l,w,h,bg){
  const r=Math.min(2,window.devicePixelRatio||1);cv.width=w*r;cv.height=h*r;const g=cv.getContext('2d');g.scale(r,r)
  if(bg){g.fillStyle=bg;g.fillRect(0,0,w,h)}
  const a=layerAspect(l);let bw=w-8,bh=bw/a;if(bh>h-8){bh=h-8;bw=bh*a}
  const s=spriteFor(l,bw*r,bh*r),kx=bw/s.sw,ky=bh/s.sh
  g.save();g.translate(w/2,h/2);g.scale(l.flipX?-1:1,l.flipY?-1:1);g.drawImage(s.c,-bw/2-s.pad*kx,-bh/2-s.pad*ky,s.c.width*kx,s.c.height*ky);g.restore()
 }
 function liveryThumb(cv,l,w,h,f='left'){
  const r=Math.min(2,window.devicePixelRatio||1);cv.width=w*r;cv.height=h*r;const g=cv.getContext('2d')
  const fr=faceRect(f,size),s=Math.min((w-10)/(fr.A+2*fr.mA),(h-8)/(fr.B+2*fr.mB))
  const tmp=document.createElement('canvas');tmp.width=cv.width;tmp.height=cv.height
  g.setTransform(r,0,0,r,0,0);drawFace(g,tmp,r,w,h,l,size,f,shapes,{s,ox:w/2-fr.A/2*s,oy:h/2-fr.B/2*s},{ghost:0,line:'rgba(255,255,255,.18)'})
 }

 // ---- panels
 function refreshHead(){
  for(const b of $$('.lv-faces button')){b.classList.toggle('lv-on',b.dataset.face===face);const n=liv.layers.filter(l=>instances(l,b.dataset.face).length).length;b.querySelector('i').textContent=n||''}
  const lb=$('.lv-facelabel');if(!lb.classList.contains('lv-warn'))lb.textContent=face==='top'?'HOOD · ROOF · DECK':FACE_NAME[face]
  $('.lv-dims').textContent=`${size[0].toFixed(2)} × ${(face==='top'?size[1]:size[2]).toFixed(2)} M`
  $('[data-act=undo]').disabled=hpos<=0;$('[data-act=redo]').disabled=hpos>=hist.length-1
 }
 function refreshCost(){const c=liveryCost(baseline,liv,owned);$('.lv-cost b').textContent='RT '+c.toLocaleString('en-US');$('.lv-cost').classList.toggle('lv-zero',!c)}
 function refreshList(){
  const ol=$('.lv-list'),before=new Map(baseline.layers.map(l=>[l.id,l]))
  $('.lv-count').textContent=`${liv.layers.length} / ${MAX_LAYERS}`
  ol.innerHTML=liv.layers.length?'':`<li class="lv-empty">No graphics yet. Pick a decal, add lettering or start from a preset.</li>`
  for(let i=liv.layers.length-1;i>=0;i--){
   const l=liv.layers[i],p=before.get(l.id),isNew=!p||(p.decal||null)!==(l.decal||null),price=isNew?layerPrice(l,owned):0
   const li=document.createElement('li');li.className='lv-item'+(l.id===sel?' lv-sel':'')+(l.hidden?' lv-hidden':'');li.dataset.id=l.id
   li.innerHTML=`<canvas class="lv-thumb"></canvas><div class="lv-iname"><b>${esc(layerName(l))}</b><small>${placeName(l)}${price?` · <em>RT ${price}</em>`:''}</small></div>
    <div class="lv-iacts"><button class="lv-ib" data-a="vis" title="${l.hidden?'Show':'Hide'}">${ico(l.hidden?'eyeoff':'eye')}</button><button class="lv-ib" data-a="up" title="Bring forward"${i===liv.layers.length-1?' disabled':''}>${ico('up')}</button><button class="lv-ib" data-a="down" title="Send backward"${i===0?' disabled':''}>${ico('down')}</button><button class="lv-ib" data-a="dup" title="Duplicate (Ctrl+D)">${ico('copy')}</button><button class="lv-ib lv-danger" data-a="del" title="Delete (Del)">${ico('trash')}</button></div>`
   ol.appendChild(li);thumb(li.querySelector('canvas'),l,52,32)
  }
  refreshHead()
 }
 $('.lv-list').addEventListener('click',e=>{
  const li=e.target.closest('.lv-item');if(!li)return;const id=li.dataset.id,b=e.target.closest('button')
  if(b){const a=b.dataset.a,l=liv.layers.find(x=>x.id===id)
   if(a==='vis'){l.hidden=!l.hidden;commit();invalidate()}else if(a==='up')move(id,1);else if(a==='down')move(id,-1);else if(a==='dup')duplicate(id);else if(a==='del')removeLayer(id)
   return}
  sel=id;const l=cur();if(l&&!instances(l,face).length)setFace(faceOf(l));refreshList();refreshProps();invalidate()
 })

 // properties of the selected layer
 const SL=[['scale','SIZE',.01,1.2,.001,v=>Math.round(v*size[0]*100)+' cm'],['rot','ROTATE',-180,180,1,v=>Math.round(v)+'°'],['sx','STRETCH W',.1,6,.01,v=>v.toFixed(2)+'×'],['sy','STRETCH H',.1,6,.01,v=>v.toFixed(2)+'×'],['opacity','OPACITY',.05,1,.01,v=>Math.round(v*100)+'%'],['x','POSITION X',-.1,1.1,.001,v=>Math.round(v*100)+''],['y','POSITION Y',-.1,1.1,.001,v=>Math.round(v*100)+'']]
 function refreshProps(){
  const p=$('.lv-props'),l=cur()
  if(!l){p.innerHTML=`<div class="lv-noselect">${ico('text')}<b>NO LAYER SELECTED</b><span>Click a graphic on the car or in the layer list. Pick decals from the library to add them to the ${FACE_NAME[face].toLowerCase()}.</span></div>`;return}
  const d=DECAL.get(l.decal),txt=isText(l)
  p.innerHTML=`<h3>${esc(layerName(l))}<span>${d?esc(d.category.toUpperCase()):'LETTERING'}</span></h3>
  ${txt?`<div class="lv-block"><input class="lv-input lv-ptext" maxlength="24" value="${esc(l.text.value)}" spellcheck="false">
   <div class="lv-seg lv-pfont">${['Race','Digits','Sans'].map(f=>`<button data-font="${f}" class="${(l.text.font||'Race')===f?'lv-on':''}" style="font-family:${FONTS[f].replace(/"/g,"'")}">${f.toUpperCase()}</button>`).join('')}</div>
   <div class="lv-seg lv-pweight">${[[500,'REG'],[700,'BOLD'],[900,'BLACK']].map(([w,n])=>`<button data-w="${w}" class="${(l.text.weight||800)==w?'lv-on':''}">${n}</button>`).join('')}<button data-t="italic" class="${l.text.italic?'lv-on':''}">ITALIC</button><button data-t="outline" class="${l.text.outline?'lv-on':''}">OUTLINE</button></div></div>`:''}
  ${d?.number?`<div class="lv-block lv-inline"><span class="lv-label">NUMBER</span><input class="lv-input lv-pnum" maxlength="3" value="${esc(l.text?.value??'9')}" spellcheck="false"></div>`:''}
  <div class="lv-block">
   <div class="lv-seg lv-ctarget"><button data-c="color" class="${ctarget==='color'?'lv-on':''}"><i style="background:${l.color}"></i>PRIMARY</button><button data-c="color2" class="${ctarget==='color2'?'lv-on':''}"><i style="background:${l.color2}"></i>SECONDARY</button></div>
   <div class="lv-swatches">${PALETTE.map(c=>`<button data-sw="${c}" style="--c:${c}" title="${c}"></button>`).join('')}</div>
   <div class="lv-hexrow"><label class="lv-custom" title="Custom colour"><input type="color" value="${l[ctarget]}"><span>${ico('plus')}</span></label><span class="lv-hash">HEX</span><input class="lv-input lv-hex" maxlength="7" value="${l[ctarget]}" spellcheck="false"></div>
  </div>
  <div class="lv-block lv-sliders">${SL.map(([k,n,a,b,st])=>`<label class="lv-row"><span>${n}</span><input type="range" data-k="${k}" min="${a}" max="${b}" step="${st}"><output data-o="${k}"></output></label>`).join('')}</div>
  <div class="lv-block lv-tools">
   <button class="lv-tool${l.flipX?' lv-on':''}" data-tool="flipx" title="Mirror graphic (M)">${ico('flipx')}<span>FLIP H</span></button>
   <button class="lv-tool${l.flipY?' lv-on':''}" data-tool="flipy" title="Flip vertically (Shift+M)">${ico('flipy')}<span>FLIP V</span></button>
   <button class="lv-tool${(l.view==='top'?l.mirror:mirrored(l))?' lv-on':''}" data-tool="both" title="${l.view==='top'?'Mirror across the centreline':'Apply to both sides'} (B)">${ico('both')}<span>${l.view==='top'?'MIRROR L/R':'BOTH SIDES'}</span></button>
   <button class="lv-tool" data-tool="center" title="Centre on the panel">${ico('center')}<span>CENTRE</span></button>
  </div>`
  syncProps()
 }
 function syncProps(){
  const l=cur(),p=$('.lv-props');if(!l||!p.querySelector('.lv-sliders'))return
  for(const[k,,,,,f]of SL){const inp=p.querySelector(`input[data-k=${k}]`),v=l[k]??(k==='opacity'||k==='sx'||k==='sy'?1:0);if(document.activeElement!==inp)inp.value=v;p.querySelector(`output[data-o=${k}]`).textContent=f(v);inp.style.setProperty('--p',((v-inp.min)/(inp.max-inp.min)*100).toFixed(1)+'%')}
  const ct=p.querySelectorAll('.lv-ctarget i');if(ct.length){ct[0].style.background=l.color;ct[1].style.background=l.color2}
  for(const b of p.querySelectorAll('[data-sw]'))b.classList.toggle('lv-on',b.dataset.sw.toLowerCase()===String(l[ctarget]).toLowerCase())
  const hx=p.querySelector('.lv-hex');if(hx&&document.activeElement!==hx)hx.value=l[ctarget]
  const ci=p.querySelector('.lv-custom input');if(ci)ci.value=/^#[0-9a-f]{6}$/i.test(l[ctarget])?l[ctarget]:'#ffffff'
 }
 const props=$('.lv-props')
 props.addEventListener('input',e=>{
  const l=cur();if(!l)return;const t=e.target
  if(t.dataset.k){l[t.dataset.k]=+t.value;changed();syncProps();return}
  if(t.classList.contains('lv-hex')){const v=t.value.trim();if(/^#?[0-9a-f]{6}$/i.test(v)){setColor(v[0]==='#'?v:'#'+v,false)}return}
  if(t.type==='color'){setColor(t.value,false);return}
  if(t.classList.contains('lv-ptext')){const a0=layerAspect(l);l.text.value=t.value.slice(0,24)||' ';const a1=layerAspect(l);l.scale=clamp(l.scale*a1/a0,.005,3);changed();syncProps();thumbSel();return}
  if(t.classList.contains('lv-pnum')){l.text={...(l.text||{}),value:t.value.replace(/[^0-9A-Za-z]/g,'').slice(0,3)||'0'};changed();thumbSel();return}
 })
 props.addEventListener('change',e=>{const t=e.target;if(t.dataset.k||t.type==='color'||t.classList.contains('lv-hex')||t.classList.contains('lv-ptext')||t.classList.contains('lv-pnum'))commit()})
 props.addEventListener('click',e=>{
  const l=cur(),b=e.target.closest('button');if(!l||!b)return
  if(b.dataset.c){ctarget=b.dataset.c;refreshProps();return}
  if(b.dataset.sw){setColor(b.dataset.sw,true);return}
  if(b.dataset.font||b.dataset.w||b.dataset.t){
   const a0=layerAspect(l);if(b.dataset.font)l.text.font=b.dataset.font;if(b.dataset.w)l.text.weight=+b.dataset.w;if(b.dataset.t==='italic')l.text.italic=!l.text.italic;if(b.dataset.t==='outline')l.text.outline=l.text.outline?0:1
   const a1=layerAspect(l);l.scale=clamp(l.scale*a1/a0,.005,3);commit();refreshProps();invalidate();return}
  const tool=b.dataset.tool
  if(tool==='flipx')l.flipX=!l.flipX
  else if(tool==='flipy')l.flipY=!l.flipY
  else if(tool==='both'){toggleBoth(l);return}
  else if(tool==='center'){if(l.view==='top')l.y=.5;else l.x=.5}
  else return
  commit();refreshProps();invalidate()
 })
 function setColor(c,doCommit){const l=cur();if(!l)return;l[ctarget]=c.toLowerCase();changed();syncProps();thumbSel();if(doCommit)commit()}
 function thumbSel(){const li=$(`.lv-item[data-id="${sel}"] canvas`),l=cur();if(li&&l)thumb(li,l,52,32);const n=$(`.lv-item[data-id="${sel}"] b`);if(n&&l)n.textContent=layerName(l)}

 // library: decals
 function refreshCats(){
  const cats=['All',...CATEGORIES];$('.lv-cats').innerHTML=cats.map(c=>`<button data-cat="${esc(c)}" class="${c===cat?'lv-on':''}">${esc(c.toUpperCase())}</button>`).join('')
 }
 function refreshGrid(){
  const g=$('.lv-grid');g.innerHTML=''
  const list=DECALS.filter(d=>cat==='All'||d.category===cat)
  let last=null
  for(const d of list){
   if(cat==='All'&&d.category!==last){last=d.category;const h=document.createElement('div');h.className='lv-gh';h.textContent=d.category.toUpperCase();g.appendChild(h)}
   const own=owned.has(d.id),b=document.createElement('button');b.className='lv-tile'+(own?' lv-owned':'');b.dataset.id=d.id;b.title=`${d.name} · ${own?'owned':'RT '+(d.number?NUMBER_PRICE:d.price)}`
   b.innerHTML=`<canvas></canvas><span class="lv-tname">${esc(d.name)}</span><span class="lv-price">${own?ico('check')+'OWNED':'RT '+(d.number?NUMBER_PRICE:d.price)}</span>`
   g.appendChild(b);tileQueue.push([b.querySelector('canvas'),d])
  }
  pumpTiles()
 }
 const tileQueue=[];let tileRaf=0
 function pumpTiles(){ // thumbnails drawn a few per frame so opening the library never stalls
  if(tileRaf)return
  tileRaf=requestAnimationFrame(function step(){tileRaf=0;const t0=performance.now();while(tileQueue.length&&performance.now()-t0<10){const[cv,d]=tileQueue.shift();if(cv.isConnected)thumb(cv,makeLayer({decal:d.id,color:d.c[0],color2:d.c[1],text:d.number?{value:'27'}:undefined}),96,54)}if(tileQueue.length)tileRaf=requestAnimationFrame(step)})
 }
 $('.lv-cats').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;cat=b.dataset.cat;refreshCats();refreshGrid();$('.lv-grid').scrollTop=0})
 $('.lv-grid').addEventListener('click',e=>{const b=e.target.closest('.lv-tile');if(b)addDecal(b.dataset.id)})

 // library: text
 function refreshText(){
  $('.lv-tdraft').value=textDraft.value
  for(const b of $$('.lv-tfont button'))b.classList.toggle('lv-on',b.dataset.font===textDraft.font)
  for(const b of $$('.lv-tweight button'))b.classList.toggle('lv-on',+b.dataset.w===textDraft.weight)
  for(const b of $$('.lv-ttog button'))b.classList.toggle('lv-on',!!textDraft[b.dataset.t])
  const cv=$('.lv-tprev'),w=cv.clientWidth||220,h=64;thumb(cv,{text:{...textDraft,value:textDraft.value||'TEXT'},color:'#f4f4f4',color2:'#ff2a2a'},w,h)
 }
 $('.lv-tdraft').addEventListener('input',e=>{textDraft.value=e.target.value.slice(0,24);refreshText()})
 $('.lv-tdraft').addEventListener('keydown',e=>{if(e.key==='Enter')addText()})
 $('[data-pane=text]').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.font)textDraft.font=b.dataset.font;if(b.dataset.w)textDraft.weight=+b.dataset.w;if(b.dataset.t)textDraft[b.dataset.t]=textDraft[b.dataset.t]?0:1;refreshText()})

 // library: presets
 function refreshPresets(){
  const box=$('.lv-cards');box.innerHTML=''
  for(const p of LIVERY_PRESETS){
   const c=liveryCost(newLivery(),p.livery,owned),b=document.createElement('button');b.className='lv-card';b.dataset.id=p.id
   b.innerHTML=`<canvas></canvas><div><b>${esc(p.name)}</b><small>${esc(p.desc)}</small></div><span class="lv-price">${p.livery.layers.length} LAYERS · RT ${c}</span>`
   box.appendChild(b);liveryThumb(b.querySelector('canvas'),p.livery,236,62)
  }
 }
 $('.lv-cards').addEventListener('click',e=>{const b=e.target.closest('.lv-card');if(!b)return;const l=presetLivery(b.dataset.id);if(!l)return;liv=l;sel=null;commit();refreshAll();flash('PRESET LOADED · CTRL+Z TO UNDO')})

 // library: saved designs
 const MAX_SLOTS=12
 function refreshSaved(){
  const box=$('.lv-slots');box.innerHTML=`<div class="lv-label">SLOTS ${saved.length} / ${MAX_SLOTS}</div>`
  if(!saved.length)box.innerHTML+=`<p class="lv-muted">Saved designs can be loaded onto this car at any time.</p>`
  saved.forEach((s,i)=>{
   const d=document.createElement('div');d.className='lv-slot';d.dataset.i=i
   d.innerHTML=`<canvas></canvas><div><b>${esc(s.name||'DESIGN '+(i+1))}</b><small>${(s.livery?.layers?.length||0)} LAYERS</small></div><button class="lv-ib" data-s="load" title="Load design">${ico('load')}</button><button class="lv-ib lv-danger" data-s="del" title="Delete design">${ico('trash')}</button>`
   box.appendChild(d);liveryThumb(d.querySelector('canvas'),normLivery(s.livery),96,30)
  })
  $('[data-act=save]').disabled=saved.length>=MAX_SLOTS
 }
 $('.lv-slots').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const i=+b.closest('.lv-slot').dataset.i,s=saved[i]
  if(b.dataset.s==='load'){liv=normLivery(s.livery);sel=null;commit();refreshAll();flash('DESIGN LOADED · CTRL+Z TO UNDO')}
  if(b.dataset.s==='del'){if(!b.classList.contains('lv-confirm')){b.classList.add('lv-confirm');b.title='Click again to delete';setTimeout(()=>b.classList.remove('lv-confirm'),2200);return}
   saved.splice(i,1);opts.onDeleteDesign?.(s.name,i);refreshSaved()}
 })
 function saveDesign(){
  if(saved.length>=MAX_SLOTS)return
  const name=($('.lv-sname').value.trim()||'DESIGN '+(saved.length+1)).toUpperCase().slice(0,22),copy=clone(liv)
  saved.push({name,livery:copy,date:Date.now()});opts.onSaveDesign?.(name,clone(copy));$('.lv-sname').value='';refreshSaved();flash('DESIGN SAVED')
 }

 // ---- header / tabs
 root.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||!root.contains(b))return
  if(b.dataset.face)setFace(b.dataset.face)
  if(b.dataset.tab){tab=b.dataset.tab;refreshTabs()}
  const a=b.dataset.act
  if(a==='undo')undo();else if(a==='redo')redo();else if(a==='fit'){zoom=1;panX=panY=0;invalidate()}
  else if(a==='zoomin'){zoom=clamp(zoom*1.25,.6,10);invalidate()}else if(a==='zoomout'){zoom=clamp(zoom/1.25,.6,10);invalidate()}
  else if(a==='addtext')addText();else if(a==='save')saveDesign()
  else if(a==='done'){(opts.onApply||opts.onClose)?.(clone(liv),liveryCost(baseline,liv,owned))}
 })
 function refreshTabs(){for(const b of $$('.lv-tabs button'))b.classList.toggle('lv-on',b.dataset.tab===tab);for(const p of $$('.lv-pane'))p.classList.toggle('lv-on',p.dataset.pane===tab);if(tab==='text')refreshText();if(tab==='presets'&&!$('.lv-card'))refreshPresets();if(tab==='saved')refreshSaved()}
 function refreshAll(){refreshHead();refreshList();refreshProps();refreshCost();invalidate()}

 refreshCats();refreshGrid();refreshTabs();refreshAll();resize()
 whenFonts(()=>{if(dead)return;refreshList();refreshGrid();if(tab==='text')refreshText();if(tab==='presets')refreshPresets();invalidate()})
 return{
  element:root,
  destroy(){dead=true;ro.disconnect();clearTimeout(keyT);clearTimeout(wheelT);clearTimeout(flashT);cancelAnimationFrame(raf);cancelAnimationFrame(previewRaf);cancelAnimationFrame(tileRaf);root.remove()},
  setLivery(l,{resetBaseline=false}={}){liv=normLivery(l);if(resetBaseline){baseline=clone(liv);hist.length=0;hist.push(JSON.stringify(liv));hpos=0}else commit();if(!cur())sel=null;refreshAll()},
  getLivery:()=>clone(liv),
  getCost:()=>liveryCost(baseline,liv,owned),
  setCar({size:s,silhouette}={}){if(s)size=s;shapes=faceShapes(silhouette,size);$('.lv-cards').innerHTML='';if(tab==='presets')refreshPresets();refreshAll()},
  setFace,select(id){sel=id;refreshAll()}
 }
}
