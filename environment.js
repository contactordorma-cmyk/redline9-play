// Both renderers use the same tree, rock, aggregate and road materials.
const files=['fir_tree_01','pine_tree_01','fir_sapling_medium','tree_small_02','jacaranda_tree','shrub_04','shrub_01','wild_rooibos_bush','rock_face_01','rock_face_02','grass_ground','gravel_ground_01','asphalt_07','pass_grass','pass_grass_n','pass_rock','pass_rock_n','pass_gravel']
let cache
export function landscape(){
 if(!cache)cache=Promise.all(files.map(f=>new Promise((ok,no)=>{
  const img=new Image();img.onload=()=>ok(img);img.onerror=no;img.src='environment/'+f+'.webp'
 }))).then(build)
 return cache
}
function surface(w,h,draw){
 const el=document.createElement('canvas');el.width=w;el.height=h
 const c=el.getContext('2d',{willReadFrequently:true})
 draw(c,w,h);return el
}
function build(imgs){
 let seed=4771
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 function crop(i,x,y,w,h,k=1){
 return surface(Math.round(w*k),Math.round(h*k),(c,W,H)=>{
  c.drawImage(imgs[i],x,y,w,h,0,0,W,H)
 })
 }
 const trees=[crop(0,0,0,374,952),crop(0,373,231,305,699),crop(2,0,0,409,652),crop(3,0,0,695,1000),crop(4,0,0,1023,735),crop(1,0,0,402,913)]
 const rocks=[8,9].map(i=>surface(800,690,(c,w,h)=>{
  c.drawImage(imgs[i],0,0,w,h)
  const gr=c.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#46566325');gr.addColorStop(.59,'#24344155');gr.addColorStop(1,'#101e22c2')
  c.globalCompositeOperation='source-atop';c.fillStyle=gr;c.fillRect(0,0,w,h)
 }))
 const brushes=[0,1,2].map(k=>surface(760,315,(c,w,h)=>{
  for(let i=0;i<53;i++){
   const x=rand()*w,hh=(.28+rand()*.68)*h*(.43+.57*Math.sin(Math.PI*x/w)),img=imgs[k===0?7:i%2===0?5:6]
   let section=k===0?4:img===imgs[5]?4:5
   const col=Math.floor(rand()*section)
   c.drawImage(img,col*1024/section,0,1024/section,img.height,x-hh*.39,h-hh,hh*.78,hh*1.15)
  }
  c.globalCompositeOperation='source-atop'
  const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#aec94f0a');g.addColorStop(.55,'#22372940');g.addColorStop(1,'#091b1ae3')
  c.fillStyle=g;c.fillRect(0,0,w,h)
 }))
 const grass=surface(1024,512,(c,w,h)=>{
  c.drawImage(imgs[10],0,0,w,h);c.globalAlpha=.12;c.drawImage(imgs[11],0,0,w,h)
 })
 const shade=trees.map(t=>surface(192,320,(c,w,h)=>{
  c.drawImage(t,0,0,w,h);c.globalCompositeOperation='source-in';c.fillStyle='#0c1926';c.fillRect(0,0,w,h)
 }))
 const asphalt=surface(1800,1024,(c,w,h)=>{
  c.drawImage(imgs[12],0,0,w,h)
  c.globalAlpha=.38;c.fillStyle='#495467';c.fillRect(0,0,w,h);c.globalAlpha=1
  for(let l of [-4.62,-3.04,-.79,.79,3.04,4.62]){
   const x=w/2+w*l/13.6,g=c.createLinearGradient(x-74,0,x+74,0)
   g.addColorStop(0,'#10131c00');g.addColorStop(.47,'#09142538');g.addColorStop(1,'#10131c00');c.fillStyle=g;c.fillRect(x-74,0,148,h)
  }
  for(let i=0;i<96000;i++){
   const x=rand()*w,y=rand()*h
   c.fillStyle=i%2?'#e7e6de25':'#09091340';c.fillRect(x,y,.65+rand()*1.45,.75+rand()*1.2)
  }
  const g=c.createLinearGradient(0,0,w,0)
  g.addColorStop(0,'#17171db5');g.addColorStop(.17,'#0f1e3009');g.addColorStop(.7,'#fff1c215');g.addColorStop(1,'#1e273377')
  c.fillStyle=g;c.fillRect(0,0,w,h)
 })
 return {trees,rocks,grass,shade,brushes,asphalt,gravel:imgs[11],
  // the young firs are the fullest conifers in the set; scaled up they make the pass forest
  firs:[crop(2,0,0,380,652),crop(2,392,56,300,548),crop(2,728,170,296,392)],
  pass:{grass:imgs[13],grassN:imgs[14],rock:imgs[15],rockN:imgs[16],gravel:imgs[17]}}
}
