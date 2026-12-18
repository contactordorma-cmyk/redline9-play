// Applies a profile customization to a player model built by cars.js.
// Paint colour and finish, wraps and a projected side vinyl (shader based),
// rim and caliper colour, window tint, ride height, underglow and two aero parts.
import * as T from './lib/three.module.min.js'
import {specs} from './power.js?v=9'
import {addHook} from './paint.js?v=1'

const FIN={
 gloss:{metalness:.05,roughness:.12,clearcoat:1,cr:.03,env:1.2},
 metallic:{metalness:.55,roughness:.24,clearcoat:1,cr:.05,env:1.32},
 pearl:{metalness:.35,roughness:.18,clearcoat:1,cr:.03,env:1.45,sheen:1},
 satin:{metalness:.3,roughness:.45,clearcoat:.3,cr:.3,env:.9},
 matte:{metalness:.12,roughness:.78,clearcoat:0,cr:.6,env:.55},
 chrome:{metalness:1,roughness:.05,clearcoat:1,cr:.02,env:1.9}
}
const WRAP_ID={none:0,stripes:1,'twin-stripes':2,carbon:3,camo:4,gradient:5,checker:6,livery:7}

function sideTexture(c){
 const el=document.createElement('canvas');el.width=1024;el.height=256
 const g=el.getContext('2d');g.clearRect(0,0,1024,256)
 g.fillStyle=c.sideColor||'#fff';g.textBaseline='middle';g.textAlign='center'
 if(c.number){
  g.beginPath();g.arc(512,128,104,0,Math.PI*2);g.fill()
  g.fillStyle='#111';g.font='bold 150px Barlow, Arial';g.fillText(String(c.number).slice(0,3),512,138)
  g.fillStyle=c.sideColor||'#fff'
 }
 if(c.side){g.font='italic bold 84px Barlow, Arial';g.fillText(String(c.side).slice(0,18).toUpperCase(),512,c.number?40:128,1000)}
 const t=new T.CanvasTexture(el);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}

function patch(mat,u){
 if(mat.userData.wrapped){Object.assign(mat.userData.uniforms,u);return}
 mat.userData.wrapped=true;mat.userData.uniforms=u
 // Chained with any other material hook (paint.js metallic flake) instead of replacing it.
 addHook(mat,'redline-wrap',sh=>{
  for(const k in u)sh.uniforms[k]=u[k]
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vObj;varying vec3 vObjN;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvObj=position;vObjN=normal;')
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vObj;varying vec3 vObjN;
uniform int uWrap;uniform vec3 uWrapColor;uniform float uLen;uniform float uWidth;
uniform sampler2D uSide;uniform float uSideOn;uniform float uSideAt;uniform float uSideSize;
float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x),f.y);}`)
  .replace('#include <color_fragment>',`#include <color_fragment>
{
 vec3 P=vObj;float ax=abs(P.x);float zl=P.z/uLen+.5;
 float m=0.;
 if(uWrap==1)m=step(ax,.2)*step(.0,1.);
 else if(uWrap==2)m=step(.1,ax)*step(ax,.24);
 else if(uWrap==3){vec2 q=floor(vec2(P.x+P.y,P.z+P.y)*38.);m=.55+.45*mod(q.x+q.y,2.);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03)*m+uWrapColor*.08,1.);m=0.;}
 else if(uWrap==4){float n=vnoise(P.xz*2.2+P.y*1.3)+.5*vnoise(P.zy*4.1);m=step(.85,n);diffuseColor.rgb=mix(diffuseColor.rgb,uWrapColor,step(1.05,n)*.9);diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb,vec3(0.),.45),m*(1.-step(1.05,n)));m=0.;}
 else if(uWrap==5)m=smoothstep(.25,.85,zl);
 else if(uWrap==6){vec2 q=floor(vec2(P.z,P.y)*6.);m=mod(q.x+q.y,2.)*step(.62,zl);}
 else if(uWrap==7){float band=abs(P.y-.55-.18*sin(zl*6.2832));m=step(band,.09)*step(uWidth*.38,ax)+step(.95,zl)*.0;}
 diffuseColor.rgb=mix(diffuseColor.rgb,uWrapColor,clamp(m,0.,1.));
 if(uSideOn>.5&&abs(vObjN.x)>.45){
  vec2 uv=vec2((zl-uSideAt)/(.42*uSideSize)+.5,(P.y-.5)/(.42*uSideSize*uLen*.25)+.5);
  if(P.x<0.)uv.x=1.-uv.x;
  if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){vec4 s=texture2D(uSide,uv);diffuseColor.rgb=mix(diffuseColor.rgb,s.rgb,s.a);}
 }
}`)
 })
}

export function applyCustom(car,c,id){
 const spec=specs[id],root=car.root
 if(!car.original){
  // Remember factory values once so "reset" is exact.
  car.original=new Map()
  root.traverse(o=>{if(o.isMesh&&!Array.isArray(o.material)&&!car.original.has(o.material))car.original.set(o.material,{color:o.material.color?.clone(),metalness:o.material.metalness,roughness:o.material.roughness,env:o.material.envMapIntensity,opacity:o.material.opacity})})
 }
 const restore=m=>{const o=car.original.get(m);if(!o)return;if(o.color)m.color.copy(o.color);m.metalness=o.metalness;m.roughness=o.roughness;m.envMapIntensity=o.env}
 const f=FIN[c.finish]||FIN.metallic
 for(const m of car.paint){
  restore(m)
  if(c.paint)m.color.set(c.paint)
  if(c.paint||c.finish!=='metallic'){m.metalness=f.metalness;m.roughness=f.roughness;m.envMapIntensity=f.env}
  if('clearcoat' in m){m.clearcoat=f.clearcoat;m.clearcoatRoughness=f.cr}
  if('sheen' in m)m.sheen=f.sheen||0
  const side=c.number||c.side
  if(side&&!car.sideTex){car.sideTex=sideTexture(c);car.sideKey=c.number+'|'+c.side+'|'+c.sideColor}
  else if(side&&car.sideKey!==c.number+'|'+c.side+'|'+c.sideColor){car.sideTex.dispose();car.sideTex=sideTexture(c);car.sideKey=c.number+'|'+c.side+'|'+c.sideColor}
  patch(m,{uWrap:{value:WRAP_ID[c.wrap]||0},uWrapColor:{value:new T.Color(c.wrapColor||'#111')},uLen:{value:spec.length},uWidth:{value:spec.width},
   uSide:{value:car.sideTex||null},uSideOn:{value:side?1:0},uSideAt:{value:c.sideAt??.5},uSideSize:{value:c.sideSize??1}})
  const u=m.userData.uniforms
  u.uWrap.value=WRAP_ID[c.wrap]||0;u.uWrapColor.value.set(c.wrapColor||'#111');u.uSide.value=car.sideTex||null;u.uSideOn.value=side?1:0;u.uSideAt.value=c.sideAt??.5;u.uSideSize.value=c.sideSize??1
 }
 root.traverse(o=>{
  if(!o.isMesh||Array.isArray(o.material))return
  const n=o.material.name||'',m=o.material
  if(/rim|wheel|alloy|forged|magnesium/i.test(n)&&!/tyre|tire|rubber/i.test(n)&&car.original.has(m)){restore(m);if(c.rim){m.color.set(c.rim);m.metalness=.8;m.roughness=.3}}
  if(/caliper|ceramic brakes/i.test(n)){restore(m);if(c.caliper)m.color.set(c.caliper)}
  if(/glazing|glass|window/i.test(n)&&!/lamp|light/i.test(n)){m.color.setHex(0x123458).lerp(new T.Color(0x020305),c.tint??.55);m.roughness=.06+.04*(c.tint??.55)}
 })
 // Ride height (mm lowered), applied to the sprung body in update().
 car.ride=(c.ride||0)*.012
 // Underglow: emissive ground decal plus a light that actually lights the road.
 if(!car.glow){
  const el=document.createElement('canvas');el.width=el.height=128;const g=el.getContext('2d')
  const r=g.createRadialGradient(64,64,4,64,64,64);r.addColorStop(0,'#fff');r.addColorStop(.5,'#ffffff80');r.addColorStop(1,'#fff0');g.fillStyle=r;g.fillRect(0,0,128,128)
  const mat=new T.MeshBasicMaterial({map:new T.CanvasTexture(el),transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.9})
  const plane=new T.Mesh(new T.PlaneGeometry(spec.width*1.7,spec.length*1.25),mat);plane.rotation.x=-Math.PI/2;plane.position.y=.012;plane.renderOrder=2
  const light=new T.PointLight(0xffffff,0,5.5,1.6);light.position.set(0,.16,0)
  const light2=light.clone();light.position.z=-spec.length*.28;light2.position.z=spec.length*.28
  car.glow={plane,light,light2};root.add(plane,light,light2)
 }
 const on=!!c.glow
 car.glow.plane.visible=on;car.glow.light.intensity=car.glow.light2.intensity=on?7:0
 if(on){car.glow.plane.material.color.set(c.glow);car.glow.light.color.set(c.glow);car.glow.light2.color.set(c.glow)}
 // Aero parts sized from the car's own dimensions.
 const carbon=car.paint[0]?new T.MeshStandardMaterial({color:0x111214,roughness:.32,metalness:.4}):null
 if(!car.aero&&carbon){
  const W=spec.width,L=spec.length
  const split=new T.Mesh(new T.BoxGeometry(W*.9,.025,.16),carbon);split.position.set(0,.1,-L*.5+.06)
  const skirts=[-1,1].map(s=>{const k=new T.Mesh(new T.BoxGeometry(.05,.05,spec.base*.95),carbon);k.position.set(s*W*.49,.13,0);return k})
  const wing=new T.Group(),blade=new T.Mesh(new T.BoxGeometry(W*.82,.025,.3),carbon);blade.position.y=.27;blade.rotation.x=-.12;wing.add(blade)
  for(const s of [-1,1]){const p=new T.Mesh(new T.BoxGeometry(.025,.3,.13),carbon);p.position.set(s*W*.28,.13,0);wing.add(p)}
  wing.position.set(0,spec.gen>1?.92:1.02,L*.5-.28)
  car.aero={split:[split,...skirts],wing};car.body.add(split,...skirts,wing)
 }
 if(car.aero){for(const o of car.aero.split)o.visible=!!c.splitter;car.aero.wing.visible=!!c.wing&&!spec.activeWing}
}
