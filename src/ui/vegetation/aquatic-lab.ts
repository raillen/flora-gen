import { aquaticBotanyDefaults,aquaticBotanyFields,aquaticCatalog,aquaticFields,aquaticSpecies,createAquaticRecipe,parseAquaticRecipe } from '../../model/assets/aquatic';
import type { AquaticRecipe } from '../../model/assets/aquatic';
import { generateAquaticAsset } from '../../generators/vegetation/aquatic-asset';
import { loadAquaticTextures } from '../../rendering/vegetation/aquatic-textures';
import { createTreeViewport } from '../../rendering/vegetation/tree-viewport';
import { bindNatureCameraTools,bindNatureWorkspace,bindRecipeImport,createNatureCategoryMarkup,createNatureHeaderMarkup,createNatureInspectorBackdropMarkup,createNatureInspectorCloseMarkup,createNatureInspectorOpenMarkup,generateNatureSeed,requireControl } from './lab-shared';
import { organizeNatureInspector,labelFor,natureNode } from './nature-inspector';
import { bindNumericSliders,bindLiveVegetation } from './vegetation-style-controls';
import { bindNatureExports } from './nature-exports';
import './nature-lab.css';
import './aquatic-lab.css';
import { pondDefaults,pondModes } from '../../rendering/vegetation/aquatic-water';
import { shaderDefinitions } from '../../rendering/shaders';

function cameraButton(id:string,label:string,icon:string,pressed?:boolean):string {
  return '<button id="'+id+'" type="button" class="studio-icon-button" title="'+label+'" aria-label="'+label+'" '+(pressed===undefined?'':'aria-pressed="'+pressed+'"')+'><i class="ph-bold ph-'+icon+'" aria-hidden="true"></i></button>';
}
function createMarkup():string {
  const cards=aquaticSpecies.map(species=>{
    const entry=aquaticCatalog[species];
    return '<button type="button" data-aquatic="'+species+'" class="nature-preset aquatic-card"><span class="aquatic-preview '+species+'" aria-hidden="true"></span><strong>'+entry.name+'</strong><small>'+entry.scientific+'</small></button>';
  }).join('');
  const botanyFields=aquaticBotanyFields.map(([key,label,min,max,step])=>`<label>${label}<input id="aquatic-botany-${key}" type="number" required min="${min}" max="${max}" step="${step}"></label>`).join('');
  const fields=aquaticFields.map(([key,label,min,max,step])=>`<label>${label}<input id="aquatic-${key}" type="number" required min="${min}" max="${max}" step="${step}"></label>`).join('');
  return `<div class="tree-lab aquatic-lab"><main class="tree-stage">
    ${createNatureHeaderMarkup()}<canvas id="tree-canvas" tabindex="0" aria-label="Visualização 3D da planta aquática"></canvas>
    <div class="viewport-view-actions">${createNatureCategoryMarkup('aquatic')}
      <button id="nature-style-open" type="button" class="studio-button"><i class="ph-bold ph-sparkle" aria-hidden="true"></i><span id="aquatic-composition-label">PBR Studio</span></button>
      <button id="nature-night" type="button" class="studio-icon-button" aria-label="Dia ou noite" aria-pressed="false"><i class="ph-bold ph-sun" aria-hidden="true"></i></button>
    </div><div class="viewport-navigation"><div class="viewport-navigation-group" role="toolbar" aria-label="Câmera">
      ${cameraButton('nature-zoom-in','Aproximar','magnifying-glass-plus')}${cameraButton('nature-zoom-out','Afastar','magnifying-glass-minus')}
      ${cameraButton('nature-camera-reset','Reenquadrar','arrows-in-cardinal')}${cameraButton('nature-auto-rotate','Rotação automática','arrows-clockwise',false)}
      ${cameraButton('nature-grid','Grade','grid-four',false)}${cameraButton('nature-wireframe','Wireframe','polygon',false)}
      <button id="aquatic-water" class="studio-icon-button" type="button" aria-label="Superfície da água" aria-pressed="true"><i class="ph-bold ph-waves" aria-hidden="true"></i></button>
    </div></div><div class="viewport-model-actions">
      <button id="aquatic-random" type="button" class="studio-button"><i class="ph-bold ph-shuffle"></i><span>Aleatório</span></button>
      <div class="nature-export-control"><button id="nature-export-open" type="button" class="studio-button studio-button-primary" aria-controls="nature-export-options" aria-expanded="false"><i class="ph-bold ph-download-simple"></i> Exportar</button>
      <div id="nature-export-options" class="studio-popover nature-export-options" hidden>
        <button id="aquatic-glb" type="button"><strong>GLB</strong><span>Modelo e materiais</span></button>
        <button id="aquatic-obj" type="button"><strong>OBJ</strong><span>Malha, UVs e normais</span></button>
        <button id="aquatic-json" type="button"><strong>JSON</strong><span>Receita</span></button>
        <button id="aquatic-html" type="button"><strong>HTML</strong><span>Apresentação 3D</span></button>
      </div></div>${createNatureInspectorOpenMarkup()}</div>
      <p id="tree-status" class="viewport-feedback" role="status" aria-live="polite"></p>
    </main>${createNatureInspectorBackdropMarkup()}<aside id="nature-inspector" aria-labelledby="nature-inspector-title">
      <div class="nature-heading"><div><span>VEGETAÇÃO / AQUÁTICAS</span><h1 id="nature-inspector-title">Inspetor de aquáticas</h1><p id="aquatic-description">Escolha uma espécie.</p></div>${createNatureInspectorCloseMarkup()}</div>
      <form id="aquatic-form"><div id="aquatic-catalog" class="nature-catalog">${cards}</div>
        <label>Seed<input id="aquatic-seed" maxlength="128" required></label>
        <label>LOD<select id="aquatic-lod"><option value="0">LOD0 · próximo</option><option value="1">LOD1 · médio</option><option value="2">LOD2 · distante</option></select></label>
        <label>Versão técnica<select id="aquatic-version"><option value="2">V2 · Botânica refinada</option><option value="1">V1 · Legado</option></select></label>
        ${fields}
        ${botanyFields}
        <label>Cor foliar<input id="aquatic-leafColor" type="color"></label><label>Cor floral<input id="aquatic-flowerColor" type="color"></label>
        <label>Shader da composição<select id="aquatic-composition"> ${pondModes.map(mode=>'<option value="'+mode+'">'+shaderDefinitions[mode].name+'</option>').join('')}</select></label>
        <fieldset id="aquatic-pond-controls" class="tree-wind"><legend>Lagoa · superfície animada</legend>
          <label>Agitação <input id="pond-agitation" type="range" min="0" max="1" step=".01" value=".28"></label>
          <label>Velocidade <input id="pond-speed" type="range" min="0" max="2" step=".05" value=".7"></label>
          <label>Direção do vento (°) <input id="pond-direction" type="range" min="0" max="360" step="5" value="35"></label>
          <label>Tamanho relativo <input id="pond-size" type="range" min="1" max="3" step=".05" value="1.25"></label>
          <label>Opacidade <input id="pond-opacity" type="range" min=".15" max=".9" step=".01" value=".68"></label>
          <label>Tonalidade (PBR) <input id="pond-tint" type="color" value="#4e9c9c"></label>
          <button id="pond-reset" type="button">Restaurar lagoa</button>
        </fieldset>
        <div id="aquatic-views" class="tree-export"><button type="button" id="aquatic-top">Vista superior</button><button type="button" id="aquatic-side">Vista lateral</button><button type="button" id="aquatic-under">Vista submersa</button><button type="button" id="aquatic-quarter">Vista ¾</button></div>
        <div id="aquatic-scene" class="tree-export"><label class="tree-import">Importar receita<input id="aquatic-import" type="file" accept=".json,application/json"></label><p>Água é apenas referência de cena; o modelo exportado conserva o pivô na linha d’água.</p></div>
        <div class="nature-submit"><span class="nature-live">Atualização automática</span><button id="aquatic-restore" type="button">Restaurar</button></div>
      </form>
    </aside></div>`;
}
export async function startAquaticLab():Promise<void>{
  document.title='Flora Gen · Aquáticas';document.body.innerHTML=createMarkup();
  const form=requireControl<HTMLFormElement>('aquatic-form'),status=requireControl('tree-status');
  const labelNodes=(keys:readonly string[])=>keys.map(key=>labelFor(`aquatic-${key}`));
  organizeNatureInspector(requireControl('nature-inspector'),[
    {name:'Modelos',nodes:[natureNode('aquatic-catalog'),...labelNodes(['seed','lod','version'])]},
    {name:'Geometria',nodes:labelNodes(['spread','height','depth','count','leafSize','curl','botany-rimHeight','botany-veinStrength','botany-variation','botany-rootDensity'])},
    {name:'Aparência',nodes:labelNodes(['composition','bloom','flowerSize','leafColor','flowerColor','botany-petalLayers','botany-opening','botany-leafRoughness','botany-surfaceRelief'])},
    {name:'Cena / Exportar',nodes:[natureNode('aquatic-pond-controls'),natureNode('aquatic-views'),natureNode('aquatic-scene')]},
  ]);
  const bar=form.querySelector('.nature-submit');if(bar)form.append(bar);
  const syncSliders=bindNumericSliders(form);
  let textureProvider:Awaited<ReturnType<typeof loadAquaticTextures>>|undefined;
  try{textureProvider=await loadAquaticTextures();}catch{status.textContent='Texturas indisponíveis; usando cores sólidas.';}
  let recipe=createAquaticRecipe(),asset:ReturnType<typeof generateAquaticAsset>|undefined;
  let showWater=true;
  const viewport=createTreeViewport(requireControl<HTMLCanvasElement>('tree-canvas'),calls=>{
    if(asset){const metrics=requireControl('tree-metrics');const value=asset.triangles.toLocaleString('pt-BR')+' tris · '+calls+' draws';if(metrics.textContent!==value)metrics.textContent=value;}
  });
  function sync():void{
    for(const [key] of aquaticFields)requireControl<HTMLInputElement>(`aquatic-${key}`).value=String(recipe.parameters[key]);
    for(const key of ['leafColor','flowerColor'] as const)requireControl<HTMLInputElement>(`aquatic-${key}`).value=recipe.parameters[key];
    requireControl<HTMLInputElement>('aquatic-seed').value=recipe.seed;
    requireControl<HTMLSelectElement>('aquatic-lod').value=String(recipe.lod);
    const entry=aquaticCatalog[recipe.species];requireControl('aquatic-description').textContent=entry.name+' · '+entry.scientific+' · '+entry.description;
    for(const button of form.querySelectorAll<HTMLButtonElement>('[data-aquatic]'))button.setAttribute('aria-pressed',String(button.dataset.aquatic===recipe.species));
    const flowering=recipe.species!=='duckweed'&&recipe.species!=='milfoil';
    for(const key of ['bloom','flowerSize','flowerColor']){labelFor(`aquatic-${key}`).hidden=!flowering;requireControl<HTMLInputElement>(`aquatic-${key}`).disabled=!flowering;}
    requireControl<HTMLSelectElement>('aquatic-version').value=String(recipe.generatorVersion);
    for(const [key] of aquaticBotanyFields){
      const control=requireControl<HTMLInputElement>(`aquatic-botany-${key}`);
      control.value=String(recipe.botany?.[key]??aquaticBotanyDefaults[key]);
      const relevant=(key==='rimHeight'||key==='veinStrength')?recipe.species==='victoria':
        key==='rootDensity'?recipe.species==='hyacinth':(key==='petalLayers'||key==='opening')?['victoria','nymphaea','lotus','hyacinth'].includes(recipe.species):true;
      control.disabled=recipe.generatorVersion===1||!relevant;labelFor(`aquatic-botany-${key}`).hidden=control.disabled;
    }
    syncSliders();
  }
  function render(next:AquaticRecipe):void{
    const start=performance.now(),preserve=Boolean(asset)&&next.species===recipe.species;
    const generated=generateAquaticAsset(next,textureProvider);asset=generated;recipe=next;
    viewport.setAsset(generated,preserve);viewport.setWaterPreview(showWater);sync();
    status.textContent=aquaticCatalog[recipe.species].name+' · '+recipe.seed+' · geração '+(performance.now()-start).toFixed(0)+' ms'+(textureProvider?'':' · cores sólidas');
  }
  function submit():void{
    try{if(!form.checkValidity())return;
      const parameters={...recipe.parameters};
      for(const [key] of aquaticFields)parameters[key]=requireControl<HTMLInputElement>(`aquatic-${key}`).valueAsNumber;
      for(const key of ['leafColor','flowerColor'] as const)parameters[key]=requireControl<HTMLInputElement>(`aquatic-${key}`).value;
      const version=Number(requireControl<HTMLSelectElement>('aquatic-version').value);
      const botany={...aquaticBotanyDefaults};for(const [key] of aquaticBotanyFields)botany[key]=requireControl<HTMLInputElement>(`aquatic-botany-${key}`).valueAsNumber;
      const next=parseAquaticRecipe({...recipe,generatorVersion:version,...(version===2?{botany}:{}),parameters,seed:requireControl<HTMLInputElement>('aquatic-seed').value,lod:Number(requireControl<HTMLSelectElement>('aquatic-lod').value)});
      if(JSON.stringify(next)!==JSON.stringify(recipe))render(next);
    }catch(error){status.textContent=error instanceof Error?error.message:'Erro ao gerar planta.';}
  }
  const live=bindLiveVegetation(form,submit,target=>target.id==='aquatic-import'||target.id==='aquatic-composition'||target.id.startsWith('pond-'));
  for(const button of form.querySelectorAll<HTMLButtonElement>('[data-aquatic]'))button.addEventListener('click',()=>{
    const species=aquaticSpecies.find(value=>value===button.dataset.aquatic);if(species){live.cancel();render(createAquaticRecipe(species,recipe.seed));}
  });
  requireControl('aquatic-random').addEventListener('click',()=>{live.cancel();render({...recipe,seed:generateNatureSeed('FL-A')});});
  requireControl('aquatic-restore').addEventListener('click',()=>{live.cancel();render(createAquaticRecipe(recipe.species,recipe.seed));});
  requireControl('aquatic-water').addEventListener('click',()=>{showWater=!showWater;requireControl('aquatic-water').setAttribute('aria-pressed',String(showWater));viewport.setWaterPreview(showWater);});
  requireControl('aquatic-top').addEventListener('click',()=>viewport.view('top'));
  requireControl('aquatic-side').addEventListener('click',()=>viewport.view('side'));
  requireControl('aquatic-under').addEventListener('click',()=>viewport.view('under'));
  requireControl('aquatic-quarter').addEventListener('click',()=>viewport.view('quarter'));
  const shaderSelect=requireControl<HTMLSelectElement>('aquatic-composition');
  shaderSelect.value='standard';
  shaderSelect.addEventListener('change',()=>{
    const mode=pondModes.find(value=>value===shaderSelect.value);if(!mode)return;
    viewport.setCompositionMode(mode);requireControl('aquatic-composition-label').textContent=shaderDefinitions[mode].name;
    requireControl<HTMLInputElement>('pond-tint').disabled=mode!=='standard';
  });
  const agitation=requireControl<HTMLInputElement>('pond-agitation'),speed=requireControl<HTMLInputElement>('pond-speed');
  const direction=requireControl<HTMLInputElement>('pond-direction'),size=requireControl<HTMLInputElement>('pond-size');
  const opacity=requireControl<HTMLInputElement>('pond-opacity'),tint=requireControl<HTMLInputElement>('pond-tint');
  function updatePond():void{
    viewport.setPondSettings({agitation:agitation.valueAsNumber,speed:speed.valueAsNumber,direction:direction.valueAsNumber,size:size.valueAsNumber,opacity:opacity.valueAsNumber,tint:tint.value});
  }
  for(const input of [agitation,speed,direction,size,opacity,tint])input.addEventListener('input',updatePond);
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  function resetPond():void{
    agitation.value=String(reducedMotion.matches?0:pondDefaults.agitation);speed.value=String(pondDefaults.speed);
    direction.value=String(pondDefaults.direction);size.value=String(pondDefaults.size);opacity.value=String(pondDefaults.opacity);tint.value=pondDefaults.tint;updatePond();
  }
  requireControl('pond-reset').addEventListener('click',resetPond);resetPond();
  bindNatureCameraTools(viewport);bindNatureWorkspace();viewport.setGrid(false);
  bindRecipeImport(requireControl<HTMLInputElement>('aquatic-import'),parseAquaticRecipe,next=>{live.cancel();render(next);},message=>{status.textContent=message;});
  bindNatureExports({prefix:'aquatic',title:'Planta aquática',getAsset:()=>asset,getRecipe:()=>recipe,beforeExport:()=>live.flush(),onStatus:message=>{status.textContent=message;}});
  window.addEventListener('pagehide',()=>viewport.dispose(),{once:true});
  render(recipe);
}
