// Graphics presets for the 3D renderer, indexed by Settings → Quality (Low, Medium, High, Ultra, Cinematic).
// World reads this table whenever the quality setting changes; edit values here, not in world.js.
//
//  dpr        render-scale cap (device pixels per CSS pixel; also capped by the screen and `budget` pixels, default 2.6 MP)
//  shadow     sun shadow-map resolution (PCF soft; the frustum follows the car, so texels stay dense)
//  exposure   ACES Filmic exposure. The scene is lit in physical-ish units, so ~1.0 is neutral.
//  post       null = draw straight to the screen (no HDR buffer). Otherwise:
//    msaa          hardware multisample count on the HDR buffer (geometry edges)
//    smaa          extra SMAA pass after tone mapping (catches specular shimmer MSAA misses)
//    bloom         highlight bloom on scene-linear HDR; threshold > 1 so only lamps, glints and the sun bloom
//    blur          camera-motion blur (player car masked out, length clamped by blurMax, shutter in seconds)
//    gtao          ground-truth ambient occlusion (wheel wells, underbody, kerbs). Costs one extra scene pass.
//    ssr           screen-space reflections in the wet road (costs nothing while the road is dry)
//    vignette      0..1 darkening toward the corners
//    chromatic     lateral chromatic aberration at the outermost frame only (0 disables)
//    grade         0..1 filmic colour grade (S-curve, warm highlights / cool shadows)
//    grain         fine luminance film grain amount (0 disables)
//
// Temporal AA is deliberately not used: at 250+ km/h with a moving camera it ghosts the road markings and
// traffic, which reads worse than MSAA+SMAA. Motion blur covers the temporal smoothing instead.
export const presets=[
 {name:'Low',   dpr:.74,shadow:512, exposure:1.0, post:null},
 {name:'Medium',dpr:1,  shadow:1024,exposure:1.0,
  post:{msaa:4,bloom:true,bloomStrength:.28,bloomRadius:.45,bloomThreshold:1.1,vignette:.2,chromatic:0}},
 {name:'High',  dpr:1.32,shadow:2048,exposure:1.0,
  post:{msaa:4,bloom:true,bloomStrength:.32,bloomRadius:.5,bloomThreshold:1.05,ssr:true,blur:true,blurMax:.026,shutter:1/120,vignette:.22,chromatic:.0018}},
 {name:'Ultra', dpr:1.7, shadow:3072,exposure:1.0,
  post:{msaa:4,smaa:true,bloom:true,bloomStrength:.34,bloomRadius:.52,bloomThreshold:1.05,ssr:true,blur:true,blurMax:.03,shutter:1/100,
   gtao:true,gtaoIntensity:.9,vignette:.22,chromatic:.0022,grade:.5}},
 // Cinematic: for screenshots, replays and strong GPUs. Higher render scale (up to 2× and a 4.2 MP budget),
 // 4K sun shadows, longer film-like shutter, stronger bloom, full filmic grade and fine grain.
 {name:'Cinematic',dpr:2,budget:4200000,shadow:4096,exposure:1.0,
  post:{msaa:4,smaa:true,bloom:true,bloomStrength:.42,bloomRadius:.6,bloomThreshold:1,ssr:true,blur:true,blurMax:.038,shutter:1/75,
   gtao:true,gtaoIntensity:1,vignette:.28,chromatic:.0026,grade:1,grain:.035}},
]
