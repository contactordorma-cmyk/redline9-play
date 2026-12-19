// Redline Nine — thunder for the storm presets (atmos.js calls back after each lightning strike).
// Synthesised from filtered noise on the engine's own AudioContext, into its 'air' bus, so the mute
// button and the master limiter apply. No recordings are touched: this is a new, separate sound.
let noise=null
function buffer(ac){
 if(noise)return noise
 const n=Math.floor(ac.sampleRate*6),b=ac.createBuffer(1,n,ac.sampleRate),d=b.getChannelData(0)
 // brown noise: the low rumble of a long discharge
 let last=0
 for(let i=0;i<n;i++){last=(last+.02*(Math.random()*2-1))/1.02;d[i]=last*3.5}
 return noise=b
}
// delay: seconds until it arrives; power 0..1; near 0 (close, sharp crack) .. 1 (far, a low roll)
export function thunder(sound,delay,power,near){
 const ac=sound?.ac,bus=sound?.bus?.air||sound?.bus?.impacts
 if(!ac||!bus||ac.state!=='running')return
 const t0=ac.currentTime+delay,len=3.2+near*2.4,src=ac.createBufferSource()
 src.buffer=buffer(ac);src.playbackRate.value=.8+Math.random()*.3
 const low=ac.createBiquadFilter();low.type='lowpass';low.Q.value=.6
 low.frequency.setValueAtTime(near<.35?1800:420,t0);low.frequency.exponentialRampToValueAtTime(70,t0+len)
 const g=ac.createGain(),peak=.9*power
 g.gain.setValueAtTime(0,t0)
 g.gain.linearRampToValueAtTime(peak*(near<.35?1:.45),t0+(near<.35?.03:.4))
 // rolling: a few swells as echoes come back off hills and buildings
 let t=t0+.5
 for(let i=0;i<4;i++){t+=.35+Math.random()*.6;g.gain.linearRampToValueAtTime(peak*(.25+Math.random()*.45)*(1-i*.18),t)}
 g.gain.exponentialRampToValueAtTime(.0008,t0+len)
 src.connect(low);low.connect(g);g.connect(bus)
 src.start(t0,Math.random()*1.5);src.stop(t0+len+.1)
}
