// Post-processing for the 3D renderer.
// HDR (half-float, MSAA) scene → [GTAO] → camera motion blur → bloom → ACES output → [SMAA] → finish.
// Everything before OutputPass is scene-linear HDR, so bloom only catches real highlights
// (lamps, brake lights, sun glints on paint and chrome) rather than bright-but-diffuse surfaces.
import * as T from './lib/three.module.min.js'
import {EffectComposer} from './lib/addons/postprocessing/EffectComposer.js'
import {RenderPass} from './lib/addons/postprocessing/RenderPass.js'
import {UnrealBloomPass} from './lib/addons/postprocessing/UnrealBloomPass.js'
import {OutputPass} from './lib/addons/postprocessing/OutputPass.js'
import {SMAAPass} from './lib/addons/postprocessing/SMAAPass.js'
import {GTAOPass} from './lib/addons/postprocessing/GTAOPass.js'
import {ssr} from './golden.js?v=1'
import {Pass,FullScreenQuad} from './lib/addons/postprocessing/Pass.js'

export const MASK_LAYER=7     // player car is drawn into the motion-blur mask on this layer

// Records the depth texture written by the RenderPass (the read buffer flips between frames).
class DepthTap extends Pass{
 constructor(){super();this.needsSwap=false;this.depth=null}
 render(r,w,read){this.depth=read.depthTexture}
}

// Keeps a half-size, mip-mapped copy of the HDR scene with linear depth in alpha. The wet road traces
// its reflections through it on the next frame (golden.js SSR).
class History extends Pass{
 constructor(tap,w,h){
  super();this.tap=tap;this.needsSwap=false
  this.rt=new T.WebGLRenderTarget(Math.max(1,w>>1),Math.max(1,h>>1),{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  this.material=new T.ShaderMaterial({uniforms:{tDiffuse:{value:null},tDepth:{value:null},uN:{value:.1},uF:{value:9000}},depthTest:false,depthWrite:false,
   vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`uniform sampler2D tDiffuse,tDepth;uniform float uN,uF;varying vec2 vUv;
   void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;if(any(isnan(c))||any(isinf(c)))c=vec3(0.);
    float z=texture2D(tDepth,vUv).x*2.-1.;gl_FragColor=vec4(clamp(c,vec3(0.),vec3(24.)),2.*uN*uF/(uF+uN-z*(uF-uN)));}`})
  this.quad=new FullScreenQuad(this.material)
 }
 setSize(w,h){this.rt.setSize(Math.max(1,w>>1),Math.max(1,h>>1))}
 render(r,w,read){
  const u=this.material.uniforms;u.tDiffuse.value=read.texture;u.tDepth.value=this.tap.depth;u.uN.value=this.cam.near;u.uF.value=this.cam.far
  r.setRenderTarget(this.rt);this.quad.render(r)
 }
 dispose(){this.rt.dispose();this.material.dispose();this.quad.dispose()}
}

// Reprojection motion blur from camera movement. The player car is masked out (it moves with
// the camera) and never smeared into the background; length is clamped so the road stays legible.
class CameraBlur extends Pass{
 constructor(tap){
  super();this.tap=tap;this.prev=new T.Matrix4();this.has=false;this.mask=null
  this.material=new T.ShaderMaterial({
   uniforms:{tDiffuse:{value:null},tDepth:{value:null},tMask:{value:null},uInvProj:{value:new T.Matrix4()},uInvView:{value:new T.Matrix4()},
    uPrev:{value:new T.Matrix4()},uStrength:{value:0},uMax:{value:.03},uFrame:{value:0}},
   vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`uniform sampler2D tDiffuse,tDepth,tMask;uniform mat4 uInvProj,uInvView,uPrev;uniform float uStrength,uMax,uFrame;varying vec2 vUv;
   float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
   void main(){
    vec4 base=texture2D(tDiffuse,vUv);
    if(uStrength<=0.){gl_FragColor=base;return;}
    float z=texture2D(tDepth,vUv).x;
    vec4 v=uInvProj*vec4(vUv*2.-1.,z*2.-1.,1.);v/=v.w;
    vec4 p=uPrev*(uInvView*v);vec2 prev=p.xy/p.w*.5+.5;
    vec2 vel=(vUv-prev)*uStrength*(1.-texture2D(tMask,vUv).r);
    float l=length(vel);if(l>uMax)vel*=uMax/l;
    if(l<.0006){gl_FragColor=base;return;}
    float j=ign(gl_FragCoord.xy+uFrame*5.588)-.5;
    vec4 acc=base;float w=1.;
    for(int i=0;i<12;i++){
     float t=(float(i)+j)/11.-.5;vec2 uv=vUv+vel*t;
     float k=1.-texture2D(tMask,uv).r;acc+=texture2D(tDiffuse,uv)*k;w+=k;
    }
    gl_FragColor=acc/w;
   }`})
  this.quad=new FullScreenQuad(this.material)
 }
 render(r,write,read){
  const u=this.material.uniforms
  u.tDiffuse.value=read.texture;u.tDepth.value=this.tap.depth;u.tMask.value=this.mask
  u.uFrame.value=(u.uFrame.value+1)%64
  if(this.renderToScreen)r.setRenderTarget(null);else{r.setRenderTarget(write);if(this.clear)r.clear()}
  this.quad.render(r)
 }
}

// Finishing: vignette, a very small lateral chromatic aberration confined to the outer frame, and (Ultra /
// Cinematic) a filmic grade (gentle S-curve, warm highlights, cool shadows) plus fine luminance grain.
const Finish={
 uniforms:{tDiffuse:{value:null},uVignette:{value:.22},uCA:{value:.0022},uGrade:{value:0},uGrain:{value:0},uSeed:{value:0}},
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D tDiffuse;uniform float uVignette,uCA,uGrade,uGrain,uSeed;varying vec2 vUv;
 float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 void main(){
  vec2 d=vUv-.5;float r=length(d);
  float edge=smoothstep(.36,.72,r);
  vec2 off=d*uCA*edge;
  vec3 c=vec3(texture2D(tDiffuse,vUv+off).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-off).b);
  c*=1.-uVignette*smoothstep(.25,.85,r*r*1.6);
  if(uGrade>0.){
   float l=dot(c,vec3(.2126,.7152,.0722));
   vec3 g=c+(c-.5)*.09-(c-.5)*(c-.5)*(c-.5)*.36;                     // soft S-curve around mid grey
   g+=mix(vec3(-.012,.004,.02),vec3(.022,.008,-.018),smoothstep(.15,.75,l));   // cool shadows, warm highlights
   g=mix(vec3(dot(g,vec3(.2126,.7152,.0722))),g,1.05);
   c=mix(c,clamp(g,0.,1.),uGrade);
  }
  if(uGrain>0.){float n=h12(gl_FragCoord.xy+uSeed*37.)-.5;float l=dot(c,vec3(.33));c+=n*uGrain*(.35+.65*(1.-l))*(.2+l);}
  gl_FragColor=vec4(c,1.);
 }`}
// Guard before anything that spreads light across pixels (blur, bloom): a single NaN/Inf from any
// shader would otherwise smear into a black screen, and isolated super-bright specular hits
// ("fireflies" from the sun on clearcoat) would make the bloom shimmer. Clamp, don't tone map.
const Sanitize={
 uniforms:{tDiffuse:{value:null},uMax:{value:48}},
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D tDiffuse;uniform float uMax;varying vec2 vUv;
 void main(){
  vec4 c=texture2D(tDiffuse,vUv);
  if(any(isnan(c))||any(isinf(c))||c.r!=c.r||c.g!=c.g||c.b!=c.b)c=vec4(0.,0.,0.,1.);
  float l=max(c.r,max(c.g,c.b));if(l>uMax)c.rgb*=uMax/l;
  gl_FragColor=vec4(max(c.rgb,vec3(0.)),c.a);
 }`}
// GTAO renders the scene once more with a normal/depth override material. Three's pass only hides
// points and lines there, so cut-out foliage, the sky dome, decals and translucent spray were drawn
// as solid geometry: the sky turned black, trees vanished and spray quads became dark boxes.
// Anything that is not opaque, solid surface stays out of the AO pre-pass.
const skipAO=m=>m&&(m.transparent||m.alphaTest>0||m.depthWrite===false||m.side===T.BackSide)
class SceneAO extends GTAOPass{
 overrideVisibility(){
  const cache=this._visibilityCache
  this.scene.traverse(o=>{
   cache.set(o,o.visible)
   if(!o.visible)return
   if(o.isPoints||o.isLine||o.isSprite||o.userData.noAO||o.renderOrder<0){o.visible=false;return}
   const m=o.material
   if(m&&(Array.isArray(m)?m.every(skipAO):skipAO(m)))o.visible=false
  })
 }
}

class ShaderStage extends Pass{
 constructor(def){super();this.material=new T.ShaderMaterial({uniforms:T.UniformsUtils.clone(def.uniforms),vertexShader:def.vertexShader,fragmentShader:def.fragmentShader});this.quad=new FullScreenQuad(this.material)}
 render(r,write,read){this.material.uniforms.tDiffuse.value=read.texture;if(this.renderToScreen)r.setRenderTarget(null);else{r.setRenderTarget(write);if(this.clear)r.clear()}this.quad.render(r)}
}

export class Post{
 constructor(renderer,scene,camera,preset){
  this.r=renderer;this.scene=scene;this.camera=camera;this.preset=preset
  const size=renderer.getDrawingBufferSize(new T.Vector2())
  const depth=new T.DepthTexture(size.x,size.y);depth.type=T.UnsignedIntType
  const rt=new T.WebGLRenderTarget(size.x,size.y,{type:T.HalfFloatType,samples:preset.msaa||0,depthTexture:depth})
  const c=this.composer=new EffectComposer(renderer,rt)
  c.setPixelRatio(1)
  c.addPass(new RenderPass(scene,camera))
  this.tap=new DepthTap();c.addPass(this.tap)
  if(preset.ssr){this.history=new History(this.tap,size.x,size.y);this.history.cam=camera;this.history.enabled=false;c.addPass(this.history)}
  this.sanitize=new ShaderStage(Sanitize);c.addPass(this.sanitize)
  if(preset.gtao){
   this.gtao=new SceneAO(scene,camera,size.x,size.y)
   this.gtao.blendIntensity=preset.gtaoIntensity??.85
   this.gtao.updateGtaoMaterial({radius:.55,distanceExponent:1.4,thickness:1.2,scale:1,samples:12})
   this.gtao.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:6,rings:2,samples:12})
   c.addPass(this.gtao)
  }
  if(preset.blur){
   this.blur=new CameraBlur(this.tap);this.blur.material.uniforms.uMax.value=preset.blurMax??.028;c.addPass(this.blur)
   this.maskRT=new T.WebGLRenderTarget(Math.max(1,size.x>>1),Math.max(1,size.y>>1))
   this.maskMat=new T.MeshBasicMaterial({color:0xffffff})
  }
  if(preset.bloom){
   this.bloom=new UnrealBloomPass(new T.Vector2(size.x,size.y),preset.bloomStrength??.32,preset.bloomRadius??.5,preset.bloomThreshold??1.05)
   c.addPass(this.bloom)
  }
  c.addPass(new OutputPass())
  if(preset.smaa)c.addPass(new SMAAPass(size.x,size.y))
  this.finish=new ShaderStage(Finish)
  this.finish.material.uniforms.uVignette.value=preset.vignette??.22
  this.finish.material.uniforms.uCA.value=preset.chromatic??.0022
  this.finish.material.uniforms.uGrade.value=preset.grade??0
  this.finish.material.uniforms.uGrain.value=preset.grain??0
  c.addPass(this.finish)
  this.prevVP=new T.Matrix4();this.hasPrev=false
 }
 setSize(w,h){
  this.composer.setSize(w,h)
  this.maskRT?.setSize(Math.max(1,w>>1),Math.max(1,h>>1))
  this.gtao?.setSize(w,h)
  this.hasPrev=false
 }
 render(dt,maskRoot,blurOn=true){
  const r=this.r,cam=this.camera
  if(this.blur){
   const u=this.blur.material.uniforms
   // Shutter ~1/110 s regardless of frame rate: blur length = velocity over the shutter time.
   const shutter=(this.preset.shutter??1/110)/Math.max(dt,1/240)
   // A camera cut (respawn, route change, view switch) is not motion: skip blur for that frame.
   const cut=this.lastPos?this.lastPos.distanceToSquared(cam.position)>(18*18):true
   this.lastPos=(this.lastPos??new T.Vector3()).copy(cam.position)
   u.uStrength.value=this.hasPrev&&!cut&&blurOn&&dt>0?Math.min(1,shutter):0
   u.uInvProj.value.copy(cam.projectionMatrixInverse);u.uInvView.value.copy(cam.matrixWorld);u.uPrev.value.copy(this.prevVP)
   // player-car mask (half resolution)
   if(maskRoot?.visible&&u.uStrength.value>0){
    const layers=cam.layers.mask,bg=this.scene.background,fog=this.scene.fog
    maskRoot.traverse(o=>o.layers.enable(MASK_LAYER))
    cam.layers.set(MASK_LAYER);this.scene.overrideMaterial=this.maskMat;this.scene.background=null;this.scene.fog=null
    const cc=r.getClearColor(new T.Color()),ca=r.getClearAlpha()
    r.setRenderTarget(this.maskRT);r.setClearColor(0x000000,1);r.clear();r.render(this.scene,cam)
    r.setClearColor(cc,ca)
    this.scene.overrideMaterial=null;this.scene.background=bg;this.scene.fog=fog;cam.layers.mask=layers
    this.blur.mask=this.maskRT.texture
   }else this.blur.mask=null
   if(!this.blur.mask){
    if(!this.blank){this.blank=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);this.blank.needsUpdate=true}
    this.blur.mask=this.blank
   }
  }
  if(this.preset.grain)this.finish.material.uniforms.uSeed.value=(this.finish.material.uniforms.uSeed.value+1)%97
  // reflections: only while the road is wet, and never from a frame taken before a camera cut
  if(this.history){
   const jump=!this.hasPrev||!this.histPos||this.histPos.distanceToSquared(cam.position)>18*18
   ssr.uSSR.value=this.wet&&this.history.enabled&&!jump?1:0
   ssr.tHist.value=this.history.rt.texture;ssr.uHistVP.value.copy(this.prevVP);ssr.uFrame.value=(ssr.uFrame.value+1)%64
   this.history.enabled=!!this.wet;this.histPos=(this.histPos??new T.Vector3()).copy(cam.position)
  }else ssr.uSSR.value=0
  this.composer.render(dt)
  this.prevVP.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);this.hasPrev=true
 }
 dispose(){ssr.uSSR.value=0;this.history?.dispose();this.composer.dispose();this.maskRT?.dispose();this.gtao?.dispose();this.blank?.dispose()}
}
