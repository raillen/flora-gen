import { shrubArtStyles,styleNames } from '../model/assets/vegetation-style';
import type { ShrubArtStyle } from '../model/assets/vegetation-style';
import { refreshArtMaterials,materialOnlyEdit } from '../rendering/vegetation-style-material';
import { styleOptionsMarkup,bindStyleControls,bindLiveVegetation,bindNumericSliders } from './vegetation-style-controls';
import { createShrubRecipe,createBoxwoodRecipe,boxwoodFields,boxwoodDefaults,parseShrubRecipe,shrubNames,shrubFields,shrubTypes } from '../model/assets/shrub';
import type { ShrubRecipe } from '../model/assets/shrub';
import { generateShrubAsset } from '../generators/vegetation/shrub-asset';
import { createTreeViewport } from '../rendering/tree-viewport';
import type { TreeView } from '../rendering/tree-viewport';
import { serializeAssetObject } from '../export/asset-obj';
import { downloadFile } from '../export/download';
import { organizeNatureInspector,labelFor,natureNode } from './nature-inspector';
import './tree-lab.css';
function field<T extends HTMLElement>(id:string):T{return natureNode(id) as T;}
export function startShrubLab(){
  document.title='PolyCraft · Arbustos';
  document.body.innerHTML=`<div class="tree-lab"><header><div class="nature-brand"><strong>PolyCraft Studio</strong><span> / Vegetação</span></div><nav aria-label="Categorias"><a href="./">Casas e prédios</a><a href="?props=trees">Árvores</a><a aria-current="page" href="?props=shrubs">Arbustos</a></nav><small>Nature Studio</small></header><main class="tree-stage"><canvas id="tree-canvas" aria-label="Visualização 3D do arbusto"></canvas><nav class="tree-views" aria-label="Vistas"><button data-view="front">Frente</button><button data-view="side">Lado</button><button data-view="top">Topo</button><button data-view="quarter">¾</button><button id="shrub-skeleton" type="button" aria-pressed="false">Esqueleto</button></nav><div id="tree-metrics" class="tree-metrics" aria-live="polite"></div></main><aside><div class="nature-heading"><span>VEGETAÇÃO / ARBUSTOS</span><h1>Inspetor de arbustos</h1><p>Modelos independentes, com hastes, folhagem e florada.</p></div><form id="shrub-form"><div id="shrub-catalog" class="nature-catalog"><button type="button" id="shrub-boxwood" class="nature-preset"><span class="nature-preset-art round" aria-hidden="true"></span>Buxinho V2</button>${shrubTypes.map(type=>`<button type="button" data-shrub="${type}" class="nature-preset"><span class="nature-preset-art ${type}" aria-hidden="true"></span>${shrubNames[type]}</button>`).join('')}</div><label>Gerador<select id="shrub-version"><option value="1">V1 · legado</option><option value="2">V2 · Buxinho</option></select></label><label>Estilo<select id="shrub-style">${styleOptionsMarkup(shrubArtStyles)}</select></label><label>Seed<input id="shrub-seed" required maxlength="128"></label><label>LOD<select id="shrub-lod"><option value="0">LOD0</option><option value="1">LOD1</option><option value="2">LOD2</option></select></label>${shrubFields.map(([key,label,min,max])=>`<label>${label}<input id="shrub-${key}" type="number" min="${min}" max="${max}" step="${key==='stemCount'?1:'any'}" required></label>`).join('')}<fieldset id="shrub-boxwood-fields" class="tree-wind"><legend>Estrutura botânica V2</legend>${boxwoodFields.map(([key,label,min,max])=>`<label>${label}<input id="shrub-${key}" type="number" min="${min}" max="${max}" step="${key==='branchLevels'?1:'any'}"></label>`).join('')}</fieldset><label>Estágio<select id="shrub-stage"><option value="foliage">Folhagem</option><option value="bloom">Florada</option><option value="bare">Sem folhas</option></select></label><label>Folhas<input type="color" id="shrub-leafColor"></label><label>Flores<input type="color" id="shrub-flowerColor"></label><fieldset id="shrub-wind" class="tree-wind"><legend>Vento</legend><label>Intensidade<input id="shrub-strength" type="range" min="0" max="1" step=".01" value=".25"></label><label>Velocidade<input id="shrub-speed" type="range" min=".25" max="3" step=".05" value="1"></label><label>Direção<input id="shrub-direction" type="range" min="0" max="360" value="30"></label></fieldset><div id="shrub-exports" class="tree-export"><button type="button" id="shrub-obj">Exportar OBJ</button><button type="button" id="shrub-json">Receita JSON</button><label class="tree-import">Importar receita<input id="shrub-import" type="file" accept=".json,application/json"></label></div><fieldset id="shrub-style-options" class="tree-wind"></fieldset><div class="nature-submit"><span class="nature-live">Atualização automática</span><button type="button" id="shrub-random">Nova seed</button></div></form><p id="tree-status" role="status"></p></aside></div>`;
  const form=field<HTMLFormElement>('shrub-form'),status=field('tree-status');
  const labels=(keys:readonly string[])=>keys.map(key=>labelFor('shrub-'+key));
  organizeNatureInspector(form.parentElement!,[{name:'Modelos',nodes:[field('shrub-catalog'),...labels(['version','style','seed','lod'])]},{name:'Geometria',nodes:[...labels(shrubFields.slice(0,7).map(f=>f[0])),field('shrub-boxwood-fields')]},{name:'Aparência',nodes:[...labels(['stage','leafColor','flowerColor','flowerDensity','flowerSize']),field('shrub-style-options')]},{name:'Cena / Exportar',nodes:[field('shrub-wind'),field('shrub-exports')]}]);
  const styleControls=bindStyleControls(field('shrub-style-options'));
  const syncSliders=bindNumericSliders(form);
  const bar=form.querySelector('.nature-submit');if(bar)form.append(bar);
  let recipe=createBoxwoodRecipe(),asset:ReturnType<typeof generateShrubAsset>|undefined;
  const viewport=createTreeViewport(field<HTMLCanvasElement>('tree-canvas'),calls=>{if(asset)field('tree-metrics').textContent=asset.triangles.toLocaleString('pt-BR')+' triângulos · '+calls+' chamadas · '+asset.metadata.dimensions[1].toFixed(2)+' m';});
  let skeleton=false;
  function applySkeleton(){if(asset){asset.group.children.forEach(child=>{child.visible=!skeleton||child.name==='bark';});viewport.redraw();}field('shrub-skeleton').setAttribute('aria-pressed',String(skeleton));}
  function controls(){
    const v2=recipe.generatorVersion===2;field<HTMLSelectElement>('shrub-version').value=String(recipe.generatorVersion);
    field('shrub-boxwood').setAttribute('aria-pressed',String(v2));
    field<HTMLFieldSetElement>('shrub-boxwood-fields').hidden=!v2;field<HTMLFieldSetElement>('shrub-boxwood-fields').disabled=!v2;
    for(const [key] of boxwoodFields)field<HTMLInputElement>('shrub-'+key).value=String(recipe.boxwood?.[key]??boxwoodDefaults[key]);
    field<HTMLInputElement>('shrub-density').min=v2?'0':'0.2';
    for(const key of ['flowerColor','flowerSize','flowerDensity'])labelFor('shrub-'+key).hidden=v2;
    field<HTMLSelectElement>('shrub-stage').querySelector<HTMLOptionElement>('option[value=bloom]')!.disabled=v2;
    styleControls.show(recipe.style,recipe.styleOptions??(recipe.style==='cartoon'?{detail:12}:undefined));labelFor('shrub-leafSize').hidden=recipe.style==='voxel'||recipe.style==='low-poly';
    for(const [key] of shrubFields)field<HTMLInputElement>('shrub-'+key).value=String(recipe.parameters[key]);
    for(const key of ['stage','leafColor','flowerColor'] as const)field<HTMLInputElement>('shrub-'+key).value=recipe.parameters[key];
    field<HTMLInputElement>('shrub-seed').value=recipe.seed;field<HTMLSelectElement>('shrub-style').value=recipe.style;field<HTMLSelectElement>('shrub-lod').value=String(recipe.lod);
    for(const button of form.querySelectorAll<HTMLButtonElement>('[data-shrub]'))button.setAttribute('aria-pressed',String(!v2&&button.dataset.shrub===recipe.parameters.type));
    syncSliders();
  }
  function wind(){viewport.setWind(Number(field<HTMLInputElement>('shrub-strength').value),Number(field<HTMLInputElement>('shrub-speed').value),Number(field<HTMLInputElement>('shrub-direction').value)*Math.PI/180);}
  function render(value:ShrubRecipe){live.cancel();if(asset&&JSON.stringify(recipe)===JSON.stringify(value))return;if(asset&&value.generatorVersion===1&&materialOnlyEdit(recipe,value)){refreshArtMaterials(asset.group,value.style,value.styleOptions);asset.recipe=value;recipe=value;viewport.redraw();return;}const next=generateShrubAsset(value),preserve=!!asset&&recipe.parameters.type===value.parameters.type;asset=next;recipe=value;viewport.setAsset(next,preserve);controls();wind();applySkeleton();status.textContent=(value.generatorVersion===2?'Buxinho V2':shrubNames[value.parameters.type])+' · '+styleNames[value.style]+' · '+value.seed;}
  function submit(){try{const numeric=Object.fromEntries(shrubFields.map(([key])=>[key,field<HTMLInputElement>('shrub-'+key).valueAsNumber]));render(parseShrubRecipe({...recipe,...(recipe.generatorVersion===2?{boxwood:Object.fromEntries(boxwoodFields.map(([key])=>[key,field<HTMLInputElement>('shrub-'+key).valueAsNumber]))}:{}),style:field<HTMLSelectElement>('shrub-style').value,styleOptions:styleControls.read(),seed:field<HTMLInputElement>('shrub-seed').value,lod:Number(field<HTMLSelectElement>('shrub-lod').value),parameters:{...recipe.parameters,...numeric,stage:field<HTMLSelectElement>('shrub-stage').value,leafColor:field<HTMLInputElement>('shrub-leafColor').value,flowerColor:field<HTMLInputElement>('shrub-flowerColor').value}}));}catch(error){status.textContent=error instanceof Error?error.message:'Erro ao gerar arbusto.';}}
  const live=bindLiveVegetation(form,submit,target=>['shrub-version','shrub-style','shrub-strength','shrub-speed','shrub-direction','shrub-import'].includes(target.id));
  field('shrub-boxwood').addEventListener('click',()=>render(createBoxwoodRecipe(recipe.seed)));
  field('shrub-version').addEventListener('change',()=>{if(field<HTMLSelectElement>('shrub-version').value==='2')render(createBoxwoodRecipe(recipe.seed));else render(createShrubRecipe('round',recipe.seed,recipe.style));});
  field('shrub-skeleton').addEventListener('click',()=>{skeleton=!skeleton;applySkeleton();});
  field<HTMLSelectElement>('shrub-style').addEventListener('change',()=>{const style=field<HTMLSelectElement>('shrub-style').value as ShrubArtStyle;if(recipe.generatorVersion===2&&style!=='stylized'){render(createShrubRecipe('round',recipe.seed,style));return;}styleControls.show(style,undefined,true);submit();});
  for(const button of form.querySelectorAll<HTMLButtonElement>('[data-shrub]'))button.addEventListener('click',()=>{const type=shrubTypes.find(v=>v===button.dataset.shrub);if(type)render({...createShrubRecipe(type,recipe.seed,recipe.style),...(recipe.styleOptions?{styleOptions:recipe.styleOptions}:{})});});
  for(const id of ['strength','speed','direction'])field('shrub-'+id).addEventListener('input',wind);
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)field<HTMLInputElement>('shrub-strength').value='0';
  field('shrub-random').addEventListener('click',()=>{field<HTMLInputElement>('shrub-seed').value='PC-S-'+crypto.getRandomValues(new Uint32Array(1))[0]!.toString(36);submit();});
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(button=>button.addEventListener('click',()=>viewport.view(button.dataset.view as TreeView)));
  field('shrub-obj').addEventListener('click',()=>{live.flush();if(asset){asset.setWind(0,0,0);downloadFile(serializeAssetObject(asset.group),'text/plain','polycraft-shrub.obj');}});
  field('shrub-json').addEventListener('click',()=>{live.flush();downloadFile(JSON.stringify(recipe,null,2),'application/json','polycraft-shrub.json');});
  field<HTMLInputElement>('shrub-import').addEventListener('change',async e=>{const input=e.currentTarget as HTMLInputElement,file=input.files?.[0];if(!file)return;try{if(file.size>65536)throw new Error('Receita muito grande.');render(parseShrubRecipe(JSON.parse(await file.text()) as unknown));}catch(error){status.textContent=error instanceof Error?error.message:'Receita inválida.';}finally{input.value='';}});
  window.addEventListener('pagehide',e=>{if(!e.persisted)viewport.dispose();},{once:true});render(recipe);
}
