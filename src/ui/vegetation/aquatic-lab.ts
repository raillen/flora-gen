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
import { maximumPondPlants,maximumPondTriangles,parseAquaticLayout } from '../../model/assets/aquatic-layout';
import type { PondPlant } from '../../rendering/vegetation/aquatic-scene';
import { downloadFile } from '../../export/download';
import { pondDefaults,pondModes,createPondAppearance,pondEffectsDefaults,pondQualityLevels } from '../../model/assets/pond-settings';
import type { PondAppearance,PondEffects } from '../../model/assets/pond-settings';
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
      <button id="pond-edit-mode" type="button" class="studio-icon-button" aria-label="Mover plantas" title="Mover plantas" aria-pressed="false"><i class="ph-bold ph-hand-grabbing" aria-hidden="true"></i></button>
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
        <fieldset id="aquatic-exemplars" class="tree-wind pond-exemplars"><legend>Composição · exemplares</legend>
          <label>Exemplar selecionado<select id="pond-plant-select"></select></label>
          <div class="pond-exemplar-actions"><button id="pond-add" type="button"><i class="ph-bold ph-plus"></i> Adicionar cópia</button><button id="pond-remove" type="button"><i class="ph-bold ph-trash"></i> Remover</button></div>
          <p id="pond-plant-summary" role="status"></p>
          <label>Posição X (m)<input id="pond-x" type="number" min="-12" max="12" step="any" value="0"></label>
          <label>Posição Z (m)<input id="pond-z" type="number" min="-12" max="12" step="any" value="0"></label>
          <label>Rotação (°)<input id="pond-rotation" type="number" min="0" max="360" step="any" value="0"></label>
          <label>Escala<input id="pond-scale" type="number" min=".25" max="3" step="any" value="1"></label>
          <button id="pond-frame" type="button">Enquadrar composição</button>
          <button id="pond-save" type="button">Salvar composição JSON</button>
          <label class="tree-import">Abrir composição<input id="pond-load" type="file" accept=".json,application/json"></label>
          <p>Escolha uma espécie no catálogo para alterar apenas o exemplar selecionado. Ative a mão na viewport para selecionar e arrastar; Esc cancela o movimento. Desative para orbitar.</p>
        </fieldset>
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
          <label>Qualidade óptica<select id="pond-quality"><option value="off">Efeitos ópticos desligados</option><option value="low">Leve · 256 px</option><option value="balanced" selected>Equilibrada · 512 px</option><option value="high">Alta · 1024 px</option></select></label>
          <label>Reflexos reais<input id="pond-reflection" type="range" min="0" max="1" step=".05" value=".65"></label>
          <label>Cáusticas subaquáticas<input id="pond-caustics" type="range" min="0" max="1" step=".05" value=".55"></label>
          <label>Movimento orgânico<input id="pond-motion" type="range" min="0" max="1" step=".05" value=".6"></label>
          <label>Correnteza<input id="pond-current" type="range" min="0" max="1" step=".05" value=".25"></label>
          <label>Direção da corrente (°)<input id="pond-current-direction" type="range" min="0" max="360" step="5" value="35"></label>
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
    {name:'Modelos',nodes:[natureNode('aquatic-exemplars'),natureNode('aquatic-catalog'),...labelNodes(['seed','lod','version'])]},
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
  let pondEditing=false;
  let plants:PondPlant[]=[];
  let selectedId=1;
  let nextId=2;
  const viewport=createTreeViewport(requireControl<HTMLCanvasElement>('tree-canvas'),calls=>{
    if(asset){const metrics=requireControl('tree-metrics');const value=plants.reduce((total,plant)=>total+plant.asset.triangles,0).toLocaleString('pt-BR')+' tris · '+plants.length+' plantas · '+calls+' draws';if(metrics.textContent!==value)metrics.textContent=value;}
  });
  const selection=requireControl<HTMLSelectElement>('pond-plant-select');
  const placementControls={
    x:requireControl<HTMLInputElement>('pond-x'),z:requireControl<HTMLInputElement>('pond-z'),
    rotation:requireControl<HTMLInputElement>('pond-rotation'),scale:requireControl<HTMLInputElement>('pond-scale'),
  };
  const selectedPlant=()=>plants.find(plant=>plant.id===selectedId);
  function syncPlacement():void{
    selection.replaceChildren(...plants.map(plant=>{
      const option=document.createElement('option');option.value=String(plant.id);
      option.textContent='#'+plant.id+' · '+aquaticCatalog[plant.recipe.species].name;return option;
    }));
    selection.value=String(selectedId);
    const selected=selectedPlant();
    if(selected)for(const key of ['x','z','rotation','scale'] as const)placementControls[key].value=String(selected[key]);
    requireControl<HTMLButtonElement>('pond-add').disabled=plants.length>=maximumPondPlants;
    requireControl<HTMLButtonElement>('pond-remove').disabled=plants.length<=1;
    requireControl('pond-plant-summary').textContent=plants.length+'/'+maximumPondPlants+' exemplares · '+plants.reduce((sum,plant)=>sum+plant.asset.triangles,0).toLocaleString('pt-BR')+' triângulos';
  }
  function refreshScene(reframe=false):void{
    const selected=selectedPlant();if(!selected)return;
    asset=selected.asset;recipe=selected.recipe;
    viewport.setAquaticScene(plants,selectedId,reframe);viewport.setWaterPreview(showWater);sync();syncPlacement();
  }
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
    const start=performance.now(),previous=selectedPlant();
    const generated=generateAquaticAsset(next,textureProvider);
    const total=plants.reduce((sum,plant)=>sum+(plant.id===selectedId?0:plant.asset.triangles),generated.triangles);
    if(total>maximumPondTriangles){generated.dispose();sync();status.textContent='Limite da composição: 600 mil triângulos. Reduza o LOD ou a densidade.';return;}
    const replacement:PondPlant={id:selectedId,x:previous?.x??0,z:previous?.z??0,rotation:previous?.rotation??0,scale:previous?.scale??1,recipe:next,asset:generated};
    plants=previous?plants.map(plant=>plant.id===selectedId?replacement:plant):[replacement];
    refreshScene(!previous||plants.length===1&&previous.recipe.species!==next.species);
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
  function selectPlant(requestedId:number):void{
    live.flush();const candidate=plants.find(plant=>plant.id===requestedId);
    if(!candidate)return;selectedId=candidate.id;asset=candidate.asset;recipe=candidate.recipe;viewport.selectAquaticPlant(selectedId);sync();syncPlacement();
  }
  selection.addEventListener('change',()=>selectPlant(Number(selection.value)));
  viewport.configurePondInteraction({
    getPosition:id=>{const plant=plants.find(candidate=>candidate.id===id);return plant?{x:plant.x,z:plant.z}:undefined;},
    select:selectPlant,
    preview:(id,position)=>{viewport.previewPondPosition(id,position.x,position.z);if(id===selectedId){placementControls.x.value=String(position.x);placementControls.z.value=String(position.z);}},
    commit:(id,position)=>{plants=plants.map(plant=>plant.id===id?{...plant,...position}:plant);refreshScene();},
  });
  requireControl('pond-edit-mode').addEventListener('click',()=>{
    pondEditing=!pondEditing;requireControl('pond-edit-mode').setAttribute('aria-pressed',String(pondEditing));
    if(pondEditing){requireControl('nature-auto-rotate').setAttribute('aria-pressed','false');viewport.view('top');}
    viewport.setPondEditing(pondEditing);status.textContent=pondEditing?'Modo mover: arraste um exemplar; Esc cancela.':'Modo câmera: orbite a composição.';
  });
  for(const key of ['x','z','rotation','scale'] as const)placementControls[key].addEventListener('change',()=>{
    const selected=selectedPlant(),control=placementControls[key];if(!selected)return;
    if(!control.checkValidity()||!Number.isFinite(control.valueAsNumber)){syncPlacement();return;}
    plants=plants.map(plant=>plant.id===selectedId?{...plant,[key]:control.valueAsNumber}:plant);
    refreshScene();
  });
  requireControl('pond-add').addEventListener('click',()=>{
    live.flush();const selected=selectedPlant();if(!selected||plants.length>=maximumPondPlants)return;
    const next=parseAquaticRecipe({...selected.recipe,seed:generateNatureSeed('FL-A')});
    const generated=generateAquaticAsset(next,textureProvider);
    if(plants.reduce((sum,plant)=>sum+plant.asset.triangles,generated.triangles)>maximumPondTriangles){generated.dispose();status.textContent='Limite de triângulos atingido. Reduza o LOD.';return;}
    const spacing=Math.max(.025,selected.recipe.parameters.spread*selected.scale*.75);
    const angle=plants.length*2.399963;
    const x=Math.max(-12,Math.min(12,selected.x+Math.cos(angle)*spacing));
    const z=Math.max(-12,Math.min(12,selected.z+Math.sin(angle)*spacing));
    selectedId=nextId++;plants=[...plants,{...selected,id:selectedId,x,z,recipe:next,asset:generated}];refreshScene(true);
    status.textContent='Exemplar adicionado. Edite a posição ou escolha outra espécie.';
  });
  requireControl('pond-remove').addEventListener('click',()=>{
    live.cancel();if(plants.length<=1)return;
    plants=plants.filter(plant=>plant.id!==selectedId);selectedId=plants[0]!.id;refreshScene(true);
  });
  requireControl('pond-frame').addEventListener('click',()=>viewport.view('quarter'));
  requireControl('pond-save').addEventListener('click',()=>{
    live.flush();const layout=parseAquaticLayout({schema:'flora-gen-aquatic-layout',version:2,appearance:readAppearance(),selectedId,plants:plants.map(({asset:unused,...placement})=>placement)});
    downloadFile(JSON.stringify(layout,null,2),'application/json','flora-gen-lagoa.json');
  });
  bindRecipeImport(requireControl<HTMLInputElement>('pond-load'),parseAquaticLayout,layout=>{
    live.cancel();const generated:PondPlant[]=[];
    try{
      for(const placement of layout.plants){
        generated.push({...placement,asset:generateAquaticAsset(placement.recipe,textureProvider)});
        if(generated.reduce((sum,plant)=>sum+plant.asset.triangles,0)>maximumPondTriangles)throw new Error('Composição acima do limite de triângulos.');
      }
    }catch(error){for(const plant of generated)plant.asset.dispose();throw error;}
    plants=generated;selectedId=layout.selectedId;nextId=Math.max(...plants.map(plant=>plant.id))+1;applyAppearance(layout.appearance??createPondAppearance());refreshScene(true);
    status.textContent='Composição restaurada.';
  },message=>{status.textContent=message;});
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
  const quality=requireControl<HTMLSelectElement>('pond-quality');
  const reflect=requireControl<HTMLInputElement>('pond-reflection'),caustics=requireControl<HTMLInputElement>('pond-caustics');
  const motion=requireControl<HTMLInputElement>('pond-motion'),current=requireControl<HTMLInputElement>('pond-current'),currentDirection=requireControl<HTMLInputElement>('pond-current-direction');
  function readEffects():PondEffects{return {quality:pondQualityLevels.find(level=>level===quality.value)??'balanced',reflection:reflect.valueAsNumber,caustics:caustics.valueAsNumber,motion:motion.valueAsNumber,current:current.valueAsNumber,currentDirection:currentDirection.valueAsNumber};}
  function setEffects(effects:PondEffects):void{quality.value=effects.quality;reflect.value=String(effects.reflection);caustics.value=String(effects.caustics);motion.value=String(effects.motion);current.value=String(effects.current);currentDirection.value=String(effects.currentDirection);updateEffects();}
  function updateEffects():void{viewport.setPondEffects(readEffects());reflect.disabled=quality.value==='off';caustics.disabled=quality.value==='off';}
  function readAppearance():PondAppearance{
    return {water:{agitation:agitation.valueAsNumber,speed:speed.valueAsNumber,direction:direction.valueAsNumber,size:size.valueAsNumber,opacity:opacity.valueAsNumber,tint:tint.value},
      shader:pondModes.find(mode=>mode===shaderSelect.value)??'standard',visible:showWater,night:requireControl('nature-night').getAttribute('aria-pressed')==='true',effects:readEffects()};
  }
  function updatePond():void{viewport.setPondSettings(readAppearance().water);}
  function applyAppearance(appearance:PondAppearance):void{
    const water=appearance.water;
    agitation.value=String(water.agitation);speed.value=String(water.speed);direction.value=String(water.direction);
    size.value=String(water.size);opacity.value=String(water.opacity);tint.value=water.tint;
    shaderSelect.value=appearance.shader;shaderSelect.dispatchEvent(new Event('change'));
    showWater=appearance.visible;requireControl('aquatic-water').setAttribute('aria-pressed',String(showWater));viewport.setWaterPreview(showWater);
    requireControl('nature-night').setAttribute('aria-pressed',String(appearance.night));viewport.setNight(appearance.night);
    updatePond();setEffects(appearance.effects??{...pondEffectsDefaults});
  }
  quality.addEventListener('change',updateEffects);
  for(const input of [reflect,caustics,motion,current,currentDirection])input.addEventListener('input',updateEffects);
  for(const input of [agitation,speed,direction,size,opacity,tint])input.addEventListener('input',updatePond);
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  function resetPond():void{
    agitation.value=String(reducedMotion.matches?0:pondDefaults.agitation);speed.value=String(pondDefaults.speed);
    direction.value=String(pondDefaults.direction);size.value=String(pondDefaults.size);opacity.value=String(pondDefaults.opacity);tint.value=pondDefaults.tint;updatePond();setEffects({...pondEffectsDefaults,...(reducedMotion.matches?{motion:0,current:0,caustics:0}:{})});
  }
  requireControl('pond-reset').addEventListener('click',resetPond);resetPond();
  bindNatureCameraTools(viewport);bindNatureWorkspace();viewport.setGrid(false);
  bindRecipeImport(requireControl<HTMLInputElement>('aquatic-import'),parseAquaticRecipe,next=>{live.cancel();render(next);},message=>{status.textContent=message;});
  bindNatureExports({prefix:'aquatic',title:'Planta aquática',getAsset:()=>asset,getRecipe:()=>recipe,beforeExport:()=>live.flush(),onStatus:message=>{status.textContent=message;}});
  window.addEventListener('pagehide',()=>viewport.dispose(),{once:true});
  render(recipe);
}
