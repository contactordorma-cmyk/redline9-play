// Interim stylised driver figures. The three named characters are meant to be
// replaced by the supplied STL models; until those files arrive, these figures
// carry each character's outfit, accessories and idle animation.
import * as T from './lib/three.module.min.js'

const mat=(color,r=.6,m=0)=>new T.MeshStandardMaterial({color,roughness:r,metalness:m})
function capsule(r,len,m){const g=new T.CapsuleGeometry(r,len,6,14);return new T.Mesh(g,m)}

export function buildFigure(ch,outfit){
 const root=new T.Group(),k=ch.height/1.8,b=ch.build
 const skin=mat(ch.skin,.55),top=mat(outfit.top?.color||'#1a1a1c',.8),jeans=mat('#25314a',.85),shoe=mat('#f1f1f1',.5)
 const parts={}
 // legs
 const hips=new T.Group();hips.position.y=.95*k;root.add(hips);parts.hips=hips
 for(const s of [-1,1]){
  const leg=new T.Group();leg.position.x=s*.1*b;hips.add(leg)
  const thigh=capsule(.075*b,.36*k,jeans);thigh.position.y=-.22*k;leg.add(thigh)
  const shin=capsule(.062*b,.36*k,jeans);shin.position.y=-.64*k;leg.add(shin)
  const foot=new T.Mesh(new T.BoxGeometry(.11,.08,.27),shoe);foot.position.set(0,-.9*k,.05);leg.add(foot)
  parts[s<0?'legL':'legR']=leg
 }
 // torso
 const spine=new T.Group();spine.position.y=.98*k;root.add(spine);parts.spine=spine
 const torso=capsule(.17*b,.36*k,top);torso.position.y=.27*k;torso.scale.z=.7;spine.add(torso);parts.torso=torso
 if(outfit.top?.trim){const stripe=new T.Mesh(new T.BoxGeometry(.36*b,.05,.26),mat(outfit.top.trim,.6));stripe.position.y=.33*k;spine.add(stripe)}
 const neck=capsule(.05,.06,skin);neck.position.y=.6*k;spine.add(neck)
 const head=new T.Group();head.position.y=.72*k;spine.add(head);parts.head=head
 const skull=new T.Mesh(new T.SphereGeometry(.105,24,18),skin);skull.scale.set(.92,1.1,1);head.add(skull)
 const hair=new T.Mesh(new T.SphereGeometry(.11,24,12,0,Math.PI*2,0,Math.PI*.5),mat(ch.hair,.9));hair.position.y=.025;head.add(hair)
 if(ch.long){const tail=capsule(.075,.22,mat(ch.hair,.9));tail.position.set(0,-.12,-.07);head.add(tail)}
 if(outfit.cap?.color){
  const cap=new T.Mesh(new T.SphereGeometry(.115,24,12,0,Math.PI*2,0,Math.PI*.5),mat(outfit.cap.color,.7));cap.position.y=.03;head.add(cap)
  const bill=new T.Mesh(new T.CylinderGeometry(.09,.09,.012,20,1,false,-Math.PI/2,Math.PI),mat(outfit.cap.color,.7));bill.position.set(0,.035,.09);bill.scale.z=1.3;head.add(bill)
 }
 if(outfit.shades?.color){
  const lens=mat('#0b0b0d',.1,.6),frame=mat(outfit.shades.color,.3,.9)
  for(const s of [-1,1]){const l=new T.Mesh(new T.BoxGeometry(.06,.035,.01),lens);l.position.set(s*.038,.015,.1);head.add(l)}
  const br=new T.Mesh(new T.BoxGeometry(.15,.008,.008),frame);br.position.set(0,.03,.105);head.add(br)
 }
 if(outfit.chain?.color){const ch2=new T.Mesh(new T.TorusGeometry(.085,.009,8,32),mat(outfit.chain.color,.25,1));ch2.rotation.x=Math.PI/2-.35;ch2.position.set(0,.52*k,.04);spine.add(ch2)}
 // arms
 for(const s of [-1,1]){
  const sh=new T.Group();sh.position.set(s*.22*b,.5*k,0);spine.add(sh)
  const upper=capsule(.055*b,.25*k,top);upper.position.y=-.16*k;sh.add(upper)
  const elbow=new T.Group();elbow.position.y=-.33*k;sh.add(elbow)
  const fore=capsule(.045*b,.22*k,top);fore.position.y=-.13*k;elbow.add(fore)
  const hand=new T.Mesh(new T.SphereGeometry(.045,14,10),skin);hand.position.y=-.3*k;hand.scale.set(.8,1.2,.6);elbow.add(hand)
  if(s<0&&outfit.watch){const w=new T.Mesh(new T.CylinderGeometry(.032,.032,.02,20),mat(outfit.watch.metal,.25,1));w.rotation.z=Math.PI/2;w.position.set(-.04,-.24*k,0);elbow.add(w)}
  parts[s<0?'armL':'armR']=sh;parts[s<0?'elbowL':'elbowR']=elbow
 }
 root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}})
 root.userData.parts=parts;root.userData.seed=Math.random()*10
 return root
}

// Idle: breathing, weight shift, glances at the car, occasional wrist check.
export function animateFigure(fig,t){
 const p=fig.userData.parts,s=t+fig.userData.seed
 const breathe=Math.sin(s*1.7)*.5+.5,shift=Math.sin(s*.45)
 p.spine.scale.set(1+.012*breathe,1,1+.02*breathe)
 p.hips.position.x=shift*.025;p.spine.position.x=shift*.02;p.spine.rotation.z=-shift*.025
 p.legL.rotation.z=.03-shift*.03;p.legR.rotation.z=-.03-shift*.03
 const look=Math.sin(s*.23)
 p.head.rotation.y=look*.55+Math.sin(s*1.3)*.03;p.head.rotation.x=.05+Math.sin(s*.7)*.03
 const check=Math.max(0,Math.sin(s*.17)-.85)/.15 // brief look at the watch
 p.armL.rotation.x=-.08-check*1.1;p.elbowL.rotation.x=-.2-check*1.5;p.armL.rotation.z=-.08-check*.2
 p.armR.rotation.x=-.05+Math.sin(s*.9)*.04;p.elbowR.rotation.x=-.15;p.armR.rotation.z=.08
 if(check>.3)p.head.rotation.set(.45*check,.25*check,0)
}
