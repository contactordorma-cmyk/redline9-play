// Key binding editor for the Controls panel (moved here from the old showroom).
import {profile,save,ACTIONS,binding} from './profile.js?v=9'
// Key binding editor for the Controls panel.
export function bindingEditor(el,changed){
 const draw=()=>{
  el.innerHTML=ACTIONS.map(([a,label])=>`<div>${label}<button data-bind="${a}">${(binding(a)||'').replace(/^Key/,'').replace('Space','Space')}</button></div>`).join('')+'<div>Controller handbrake<button id="padHB">'+['A / Cross','B / Circle','X / Square','Y / Triangle'][profile.pad.handbrake]+'</button></div><div><button id="bindReset">Reset bindings</button></div>'
  el.querySelectorAll('[data-bind]').forEach(b=>b.onclick=()=>{
   b.textContent='Press a key…';b.classList.add('listen')
   const take=e=>{e.preventDefault();e.stopPropagation();window.removeEventListener('keydown',take,true)
    if(e.code!=='Escape'){for(const [a] of ACTIONS)if(binding(a)===e.code&&a!==b.dataset.bind)profile.bind[a]=binding(b.dataset.bind);profile.bind[b.dataset.bind]=e.code;save()}
    draw();changed?.()}
   window.addEventListener('keydown',take,true)
  })
  el.querySelector('#padHB').onclick=()=>{profile.pad.handbrake=(profile.pad.handbrake+1)%4;save();draw()}
  el.querySelector('#bindReset').onclick=()=>{profile.bind={};save();draw();changed?.()}
 }
 draw()
}
