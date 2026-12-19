// Placement data for the car models built by Tools/cars/import-car.mjs.
// Game body coordinates (cars.js turns each model by 180°): x to the car's left, nose toward -z.
// Lamp glows, exhaust flames and the garage vapour follow the real lamps and tailpipes, as
// measured on each model with Tools/cars/probe.mjs. Only placement and body size live here:
// power.js (engine, gearing and every value the audio reads) is left untouched.
import {specs} from './power.js?v=10'
export const HQ={
 svj:{size:[4.943,2.098],look:{tail:2.26,lampY:.8,lampX:.74,signalX:.83,jet:.286,jetY:.62,jetZ:2.36,vapour:.286,cone:.286,coneY:.62,coneZ:2.34}},
 gtr:{look:{tail:2.23,lampY:.89,lampX:.62,signalX:.7,jet:.71,pair:.574,jetY:.33,jetZ:2.26,vapour:.64}},
 m5:{look:{tail:2.4,lampY:.87,lampX:.63,signalX:.7,jet:.52,jetY:.3,jetZ:2.44,vapour:.52}},
 rcf:{look:{tail:2.24,lampY:.875,lampX:.64,signalX:.7,jet:.582,pair:.494,jetY:.27,jetZ:2.22,vapour:.54}},
 gt:{look:{tail:2.27,lampY:.82,lampX:.6,signalX:.68,jet:.621,jetY:.3,jetZ:2.24,vapour:.62}},
 zr1x:{look:{tail:2.22,lampY:.77,lampX:.8,signalX:.86,jet:.804,pair:.702,jetY:.3,jetZ:2.17,vapour:.75,quad:false,center:false}},
 r8:{look:{tail:2.06,lampY:.73,lampX:.7,signalX:.76,jet:.708,pair:.596,jetY:.3,jetZ:2.08,vapour:.65}}
}
for(const s of specs){
 const h=HQ[s.key];if(!h)continue
 s.look={...s.look,...h.look}
 if(h.size)[s.length,s.width]=h.size
}
