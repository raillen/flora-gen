import * as Three from 'three';
import { generateDeciduousTree } from '../generators/vegetation/deciduous-tree';
import { createTreeRecipe, parseTreeRecipe, treePresets } from '../model/assets/tree';
import type { TreeRecipe, TreeSpecies, TreeParameters } from '../model/assets/tree';
import { serializeAssetObject, serializeTreeRecipe } from '../export/asset-obj';
import { createBarkTexture, createFoliageAtlas } from '../rendering/botanical-textures';
import { downloadFile } from '../export/download';
import { createTreeViewport } from '../rendering/tree-viewport';
import type { TreeView } from '../rendering/tree-viewport';
import './tree-lab.css';

const fields:readonly [keyof Pick<TreeParameters,'height'|'trunkRadius'|'curvature'|'crownWidth'|'density'|'rootExposure'>,string,number,number][]=[
  ['height','Altura nominal (m)',1.5,12],['trunkRadius','Raio do tronco (m)',0.06,0.9],
  ['curvature','Curvatura',0,1],['crownWidth','Largura da copa',0.45,1.5],
  ['density','Densidade dos galhos',0.2,1],['rootExposure','Raízes expostas',0,1]
];

function element<Type extends HTMLElement>(id:string):Type{
  const result=document.getElementById(id);
  if(!result)throw new Error('Controle ausente: '+id);
  return result as Type;
}

function markup(){
  return `<div class="tree-lab">
    <header><a href="./">← Casas e prédios</a><div><strong>PolyCraft Studio</strong><span> / Laboratório de natureza</span></div><small>P0 · experimental</small></header>
    <main class="tree-stage"><canvas id="tree-canvas" aria-label="Visualização tridimensional da árvore; use os botões de vista ou arraste para orbitar"></canvas>
      <nav class="tree-views" aria-label="Vistas da árvore">
        <button data-view="front">Frente</button><button data-view="side">Lado</button><button data-view="back">Costas</button><button data-view="top">Topo</button><button data-view="quarter">¾</button>
      </nav>
      <div class="tree-metrics" id="tree-metrics" aria-live="polite"></div></main>
    <aside><h1>Vegetação procedural</h1><p>V3: folhagem recortada, casca texturizada e vento. Compare V1/V2 e teste árvores ou arbustos.</p>
      <form id="tree-form">
        <label>Gerador<select id="tree-version"><option value="3">V3 — folhas e vento</option><option value="2">V2 — copas lobadas</option><option value="1">V1 — original</option></select></label>
        <label>Forma<select id="tree-form-kind"><option value="tree">Árvore</option><option value="shrub">Arbusto</option></select></label>
        <label>Espécie<select id="tree-species"><option value="oak">Carvalho</option><option value="willow">Salgueiro</option><option value="maple">Bordo</option><option value="birch">Bétula</option></select></label>
        <label>Seed<input id="tree-seed" maxlength="128" required autocomplete="off"></label>
        <label>Estação<select id="tree-season"><option value="spring">Primavera</option><option value="summer">Verão</option><option value="autumn">Outono</option><option value="winter">Inverno</option></select></label>
        <label>Idade<select id="tree-age"><option value="young">Jovem</option><option value="adult">Adulta</option><option value="old">Antiga</option></select></label>
        <label>Saúde<select id="tree-health"><option value="healthy">Saudável</option><option value="dry">Seca</option><option value="dead">Morta</option></select></label>
        <label>Detalhe<select id="tree-lod"><option value="0">LOD0 — próximo</option><option value="1">LOD1 — médio</option><option value="2">LOD2 — distante</option></select></label>
        ${fields.map(([key,label,min,max])=>`<label>${label}<input id="tree-${key}" type="number" min="${min}" max="${max}" step="any" required></label>`).join('')}
        <button type="submit" class="tree-primary">Gerar árvore</button>
        <button type="button" id="tree-random">Nova seed</button>
      </form>
      <fieldset class="tree-wind"><legend>Vento · V3</legend><label><span>Intensidade <output id="wind-value">35%</output></span><input id="tree-wind" type="range" min="0" max="100" value="35"></label><label>Velocidade<input id="tree-wind-speed" type="range" min="0.25" max="3" step="0.05" value="1"></label><label>Direção (°)<input id="tree-wind-direction" type="range" min="0" max="360" value="30"></label><button id="tree-wind-toggle" type="button">Pausar vento</button></fieldset>
      <div class="tree-export"><button id="tree-foliage-png">Atlas PNG</button><button id="tree-bark-png">Casca PNG</button><button id="tree-obj">Exportar OBJ</button><button id="tree-json">Receita JSON</button><label class="tree-import">Importar receita<input id="tree-import" type="file" accept=".json,application/json"></label></div>
      <p class="tree-note">OBJ estático inclui geometria, UVs e normais. Baixe os PNGs separadamente; MTL/GLB e vento exportável continuam pendentes.</p>
      <p id="tree-status" role="status" aria-live="polite"></p>
    </aside></div>`;
}

export function startTreeLab(){
  document.body.innerHTML=markup();
  document.title='PolyCraft · Laboratório de natureza';
  let recipe=createTreeRecipe();
  let asset:ReturnType<typeof generateDeciduousTree>|undefined;
  let calls=0;
  let windPaused=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function updateWind(){
    const intensity=Number(element<HTMLInputElement>('tree-wind').value);
    element('wind-value').textContent=intensity+'%';
    element('tree-wind-toggle').textContent=windPaused?'Ativar vento':'Pausar vento';
    viewport.setWind(windPaused?0:intensity/100,Number(element<HTMLInputElement>('tree-wind-speed').value),Number(element<HTMLInputElement>('tree-wind-direction').value)*Math.PI/180);
  }
  const status=element<HTMLParagraphElement>('tree-status');
  function updateMetrics(){
    if(!asset)return;
    element('tree-metrics').textContent=`${asset.triangles.toLocaleString('pt-BR')} triângulos · ${asset.group.children.length} meshes · ${calls} chamadas (viewport) · ${asset.metadata.dimensions[1].toFixed(2)} m`;
  }
  const viewport=createTreeViewport(element<HTMLCanvasElement>('tree-canvas'),value=>{calls=value;updateMetrics();});
  function setControls(value:TreeRecipe){
    const p=value.parameters;
    element<HTMLSelectElement>('tree-version').value=String(value.generatorVersion);
    element<HTMLSelectElement>('tree-form-kind').value=p.form??'tree';
    element<HTMLSelectElement>('tree-form-kind').disabled=value.generatorVersion!==3;
    element<HTMLInputElement>('tree-height').min=p.form==='shrub'?'0.5':'1.5';
    element<HTMLSelectElement>('tree-species').value=p.species;
    element<HTMLInputElement>('tree-seed').value=value.seed;
    element<HTMLSelectElement>('tree-season').value=p.season;
    element<HTMLSelectElement>('tree-age').value=p.age;
    element<HTMLSelectElement>('tree-health').value=p.health;
    element<HTMLSelectElement>('tree-lod').value=String(value.lod);
    for(const [key] of fields)element<HTMLInputElement>('tree-'+key).value=String(p[key]);
  }
  function readControls(){
    const parameters=Object.fromEntries(fields.map(([key])=>[key,element<HTMLInputElement>('tree-'+key).valueAsNumber]));
    return parseTreeRecipe({...recipe,generatorVersion:Number(element<HTMLSelectElement>('tree-version').value),seed:element<HTMLInputElement>('tree-seed').value,lod:Number(element<HTMLSelectElement>('tree-lod').value),
      parameters:{...parameters,...(Number(element<HTMLSelectElement>('tree-version').value)===3&&element<HTMLSelectElement>('tree-form-kind').value==='shrub'?{form:'shrub'}:{}),species:element<HTMLSelectElement>('tree-species').value,season:element<HTMLSelectElement>('tree-season').value,
        age:element<HTMLSelectElement>('tree-age').value,health:element<HTMLSelectElement>('tree-health').value}});
  }
  function render(next:TreeRecipe){
    const generated=generateDeciduousTree(next,kind=>{
      const texture=new Three.CanvasTexture(kind==='foliage'?createFoliageAtlas(next.parameters):createBarkTexture(next.parameters));
      texture.encoding=Three.sRGBEncoding;texture.anisotropy=4;
      texture.wrapS=texture.wrapT=kind==='foliage'?Three.ClampToEdgeWrapping:Three.RepeatWrapping;
      return texture;
    });
    viewport.setAsset(generated);asset=generated;recipe=next;setControls(recipe);updateMetrics();updateWind();
    status.textContent='Árvore V'+recipe.generatorVersion+' gerada com seed '+recipe.seed+'.';
  }
  function submit(){
    try{render(readControls());}catch(error){status.textContent=error instanceof Error?error.message:'Não foi possível gerar a árvore.';}
  }
  element<HTMLFormElement>('tree-form').addEventListener('submit',event=>{event.preventDefault();submit();});
  element<HTMLSelectElement>('tree-version').addEventListener('change',()=>{
    const version=Number(element<HTMLSelectElement>('tree-version').value);
    if(version!==3&&recipe.parameters.form==='shrub'){
      const species=recipe.parameters.species;
      setControls({...recipe,generatorVersion:version as 1|2,parameters:{...treePresets[species]}});
    }
    submit();
  });
  element<HTMLSelectElement>('tree-form-kind').addEventListener('change',()=>{
    const isShrub=element<HTMLSelectElement>('tree-form-kind').value==='shrub';
    if(isShrub){setControls({...recipe,generatorVersion:3,parameters:{...treePresets[recipe.parameters.species],form:'shrub',height:1.45,trunkRadius:0.075,crownWidth:1.1,density:0.94,rootExposure:0}});}
    else{setControls({...recipe,generatorVersion:3,parameters:{...treePresets[recipe.parameters.species]}});}
    submit();
  });
  for(const id of ['tree-wind','tree-wind-speed','tree-wind-direction'])element(id).addEventListener('input',updateWind);
  element('tree-wind-toggle').addEventListener('click',()=>{windPaused=!windPaused;updateWind();});
  function downloadTexture(kind:'foliage'|'bark'){
    const image=kind==='foliage'?createFoliageAtlas(recipe.parameters):createBarkTexture(recipe.parameters);
    image.toBlob(blob=>{if(!blob){status.textContent='Falha ao gerar PNG.';return;}const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='polycraft-'+recipe.parameters.species+'-'+kind+'.png';link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');
  }
  element('tree-foliage-png').addEventListener('click',()=>downloadTexture('foliage'));
  element('tree-bark-png').addEventListener('click',()=>downloadTexture('bark'));
  element<HTMLSelectElement>('tree-species').addEventListener('change',()=>{
    const species=element<HTMLSelectElement>('tree-species').value as TreeSpecies;
    const preset=treePresets[species];if(!preset)return;
    setControls({...recipe,seed:element<HTMLInputElement>('tree-seed').value,parameters:recipe.parameters.form==='shrub'?{...preset,form:'shrub',height:1.45,trunkRadius:0.075,crownWidth:1.1,density:0.94,rootExposure:0}:{...preset}});submit();
  });
  element('tree-random').addEventListener('click',()=>{
    const values=crypto.getRandomValues(new Uint32Array(2));
    element<HTMLInputElement>('tree-seed').value='PC-'+values[0]!.toString(36).toUpperCase()+'-'+values[1]!.toString(36).toUpperCase();
    submit();
  });
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(button=>button.addEventListener('click',()=>viewport.view(button.dataset.view as TreeView)));
  element('tree-obj').addEventListener('click',()=>{if(asset){asset.setWind(0,0,0);downloadFile(serializeAssetObject(asset.group),'text/plain','polycraft-tree.obj');}});
  element('tree-json').addEventListener('click',()=>downloadFile(serializeTreeRecipe(recipe),'application/json','polycraft-tree.json'));
  element<HTMLInputElement>('tree-import').addEventListener('change',async event=>{
    const input=event.currentTarget as HTMLInputElement;
    const file=input.files?.[0];if(!file)return;
    try{if(file.size>65536)throw new Error('Receita muito grande.');render(parseTreeRecipe(JSON.parse(await file.text()) as unknown));}
    catch(error){status.textContent=error instanceof Error?error.message:'Receita inválida.';}
    finally{input.value='';}
  });
  window.addEventListener('pagehide',event=>{if(!event.persisted)viewport.dispose();},{once:true});
  render(recipe);
}
