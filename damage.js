// Damage model: six tiers on one 0-100 scale (drive.damage). Each tier carries real consequences:
// bodywork dents, wheel alignment pull, power and top-speed loss, coolant steam, misfires and limp mode.
// 100 is TOTALED. Scrapes (glancing hits) can never total a car; only a solid impact can.
export const TIERS=[
 {key:'clean',at:0,name:'',line:'',color:'#7fd38a',power:1,top:1,pull:0,steam:0,smoke:0,misfire:0,dent:0},
 {key:'minor',at:1,name:'MINOR DAMAGE',line:'Cosmetic only · no effect on the car',color:'#cfe07a',power:1,top:1,pull:0,steam:0,smoke:0,misfire:0,dent:0},
 {key:'moderate',at:20,name:'MODERATE DAMAGE',line:'Panels bent · alignment knocked out',color:'#ffd05a',power:1,top:.985,pull:.035,steam:0,smoke:0,misfire:0,dent:.055},
 {key:'severe',at:40,name:'SEVERE DAMAGE',line:'Crushed corner · suspension bent',color:'#ff9f3d',power:.94,top:.95,pull:.06,steam:0,smoke:0,misfire:0,dent:.11},
 {key:'mechanical',at:60,name:'MECHANICAL FAILURE',line:'Cooling breached · power down',color:'#ff6a2b',power:.8,top:.86,pull:.075,steam:.55,smoke:.1,misfire:.06,dent:.15},
 {key:'critical',at:80,name:'CRITICAL DAMAGE',line:'Limp mode · one more hit totals it',color:'#ff3426',power:.58,top:.7,pull:.09,steam:.35,smoke:.85,misfire:.45,dent:.2},
 {key:'totaled',at:100,name:'TOTALED',line:'',color:'#ff2a1f',power:0,top:0,pull:0,steam:0,smoke:1,misfire:0,dent:.53}
]
export function tierIndex(damage){
 let i=0
 for(let k=1;k<TIERS.length;k++)if(damage>=TIERS[k].at)i=k
 return i
}
export const tierOf=damage=>TIERS[tierIndex(damage)]
// Where the engine sits (smoke and steam come from there): rear (911), mid, or front (default).
const ENGINE={rs:-1,svj:-.25,r8:-.25,jesko:-.25,zr1x:-.25}
export const engineAt=key=>ENGINE[key]??1
// Blend between tiers so effects do not step abruptly (damage 59 -> 61 is not a cliff).
export function effects(damage){
 const i=tierIndex(damage),a=TIERS[i],b=TIERS[Math.min(i+1,TIERS.length-2)]
 if(i===0||i>=TIERS.length-1||b===a)return a
 const t=Math.max(0,Math.min(1,(damage-a.at)/(b.at-a.at)))*.35
 const mix=k=>a[k]+(b[k]-a[k])*t
 return {...a,power:mix('power'),top:mix('top'),pull:mix('pull')}
}
// Slow-motion curve for the TOTALED sequence, by real seconds since the impact:
// the hit and crumple play at full speed, then time drops to 22% while the camera swings round,
// then eases back to real time.
export function wreckScale(real){
 if(real<.36)return 1
 if(real<.5)return 1-.78*(real-.36)/.14
 if(real<2.25)return .22
 if(real<3.05)return .22+.78*((real-2.25)/.8)**2
 return 1
}
