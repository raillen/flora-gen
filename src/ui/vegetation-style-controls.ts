import { styleFields,styleNames } from '../model/assets/vegetation-style';
import type { StyleOptions,VegetationStyle } from '../model/assets/vegetation-style';
export function styleOptionsMarkup(styles:readonly VegetationStyle[]){
  return styles.map(style=>`<option value="${style}">${styleNames[style]}</option>`).join('');
}
export function bindStyleControls(root:HTMLElement){
  let active:VegetationStyle|undefined;
  const saved=new Map<VegetationStyle,StyleOptions>();
  function read():StyleOptions|undefined{
    if(!active||!styleFields[active].length)return undefined;
    const values:StyleOptions={};
    for(const input of root.querySelectorAll<HTMLInputElement|HTMLSelectElement>('[data-style-key]')){
      const field=styleFields[active].find(entry=>entry[0]===input.dataset.styleKey);
      if(field)values[field[0]]=Number(input.value);
    }
    return values;
  }
  function show(style:VegetationStyle,options?:StyleOptions,restore=false){
    if(active&&active!==style){const previous=read();if(previous)saved.set(active,previous);}
    if(restore)options=saved.get(style);
    active=style;root.hidden=!styleFields[style].length;
    if(active===style&&root.dataset.style===style){
      for(const input of root.querySelectorAll<HTMLInputElement|HTMLSelectElement>('[data-style-key]')){
        const field=styleFields[style].find(entry=>entry[0]===input.dataset.styleKey);
        if(field)input.value=String(options?.[field[0]]??field[5]);
        const output=input.parentElement?.querySelector('output');if(output)output.value=input.value;
      }
      return;
    }
    root.dataset.style=style;
    root.innerHTML='<legend>Design · '+styleNames[style]+'</legend>'+styleFields[style].map(([key,label,min,max,step,defaultValue])=>{
      const value=options?.[key]??defaultValue;
      return key==='textureSize'?`<label>${label}<select data-style-key="${key}">${[16,32,64,128].map(size=>`<option value="${size}" ${value===size?'selected':''}>${size} px</option>`).join('')}</select></label>`:`<label><span>${label} <output>${value}</output></span><input data-style-key="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
    }).join('');
  }
  root.addEventListener('input',event=>{const input=event.target;if(input instanceof HTMLInputElement){const output=input.parentElement?.querySelector('output');if(output)output.value=input.value;}});
  return {show,read};
}
/** Live geometry edits coalesce; a material-only slider does not need to wait. */
export function bindLiveVegetation(form:HTMLFormElement,apply:()=>void,skip:(target:HTMLElement)=>boolean){
  let timer:number|undefined,frame=0;
  function cancel(){if(timer!==undefined)window.clearTimeout(timer);timer=undefined;if(frame)cancelAnimationFrame(frame);frame=0;}
  function flush(){cancel();apply();}
  function schedule(event:Event){
    const target=event.target;
    if(!(target instanceof HTMLInputElement||target instanceof HTMLSelectElement)||skip(target)||target.disabled||target.type==='file'||target.classList.contains('nature-scrubber'))return;
    if(!target.checkValidity()||(target.type==='number'&&!Number.isFinite(target.valueAsNumber)))return;
    cancel();
    if(target.dataset.styleKey&&['brushScale','brushStrength','bands','textureSize'].includes(target.dataset.styleKey)){frame=requestAnimationFrame(flush);return;}
    timer=window.setTimeout(flush,event.type==='change'?0:140);
  }
  form.addEventListener('input',schedule);form.addEventListener('change',schedule);
  form.addEventListener('submit',event=>{event.preventDefault();flush();});
  window.addEventListener('pagehide',cancel,{once:true});
  return {cancel,flush};
}

/** Match the building inspector: precise numeric entry and a scrubber for quick edits. */
export function bindNumericSliders(form:HTMLFormElement){
  const pairs:{number:HTMLInputElement;slider:HTMLInputElement}[]=[];
  for(const number of form.querySelectorAll<HTMLInputElement>('input[type="number"]')){
    const label=number.closest('label');if(!label||!number.min||!number.max)continue;
    const slider=document.createElement('input');slider.type='range';slider.className='nature-scrubber';
    slider.setAttribute('aria-label',(label.textContent??'Valor').trim()+' (controle deslizante)');
    const sync=()=>{
      slider.min=number.min;slider.max=number.max;
      slider.step=number.step==='any'||!number.step?String((Number(number.max)-Number(number.min))>5?0.05:0.01):number.step;
      slider.value=number.value;slider.disabled=number.disabled;
    };
    for(const event of ['input','change'] as const)slider.addEventListener(event,()=>{
      number.value=slider.value;number.dispatchEvent(new Event(event,{bubbles:true}));
    });
    number.addEventListener('input',sync);number.addEventListener('change',sync);
    label.append(slider);pairs.push({number,slider});
    sync();
  }
  return ()=>{
    for(const {number,slider} of pairs){slider.min=number.min;slider.max=number.max;slider.value=number.value;slider.disabled=number.disabled;}
  };
}
