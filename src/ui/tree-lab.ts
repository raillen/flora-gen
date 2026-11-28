import * as Three from 'three';
import { generateDeciduousTree } from '../generators/vegetation/deciduous-tree';
import { createTreeRecipe, parseTreeRecipe, treePresets, vegetationDefaults, ornamentalPresets, flowerDefaultsV5, woodDefaultsV7, fusionDefaultsV8, crownDefaultsV9, materialDefaultsV10 } from '../model/assets/tree';
import type { TreeRecipe, TreeSpecies, TreeParameters, OrnamentalPreset } from '../model/assets/tree';
import { serializeAssetObject, serializeTreeRecipe } from '../export/asset-obj';
import { createBarkTexture, createFoliageAtlas } from '../rendering/botanical-textures';
import { createBarkMapsV4, createFlowerAtlasV4, createFoliageAtlasV4 } from '../rendering/botanical-textures-v4';
import { createSingleFlowerAtlasV5 } from '../rendering/flower-textures-v5';
import { createBakeSources } from '../generators/vegetation/vegetation-v6';
import { bakeFlowerMaps } from '../rendering/flower-bake-v6';
import type { BakedFlowerMaps } from '../rendering/flower-bake-v6';
import { generateBarkPixelsV7 } from '../rendering/bark-v7';
import type { BarkPixels } from '../rendering/bark-v7';
import { downloadFile } from '../export/download';
import { createTreeViewport } from '../rendering/tree-viewport';
import type { TreeView } from '../rendering/tree-viewport';
import './tree-lab.css';
import { treeStyles,styleNames } from '../model/assets/vegetation-style';
import type { TreeStyle } from '../model/assets/vegetation-style';
import { refreshArtMaterials,materialOnlyEdit } from '../rendering/vegetation-style-material';
import { styleOptionsMarkup,bindStyleControls,bindLiveVegetation,bindNumericSliders } from './vegetation-style-controls';
import { organizeNatureInspector, labelFor, natureNode } from './nature-inspector';

const fields:readonly [keyof Pick<TreeParameters,'height'|'trunkRadius'|'curvature'|'crownWidth'|'density'|'rootExposure'>,string,number,number][]=[
  ['height','Altura nominal (m)',1.5,12],['trunkRadius','Raio do tronco (m)',0.06,0.9],
  ['curvature','Curvatura',0,1],['crownWidth','Largura da copa',0.45,1.5],
  ['density','Densidade dos galhos',0.2,1],['rootExposure','Raízes expostas',0,1]
];

const advancedFields = [
 ['branchStart','Início da copa',0.15,0.70],['branchSpread','Abertura dos galhos',0.55,1.5],
 ['asymmetry','Assimetria',0,1],['leafDensity','Densidade de folhas',0,1],['leafScale','Escala das folhas',0.45,1.7],
 ['flowerDensity','Densidade de flores',0,1],['flowerScale','Escala das flores',0.5,1.6],
 ['barkRelief','Relevo da casca',0,1],['moss','Musgo na casca',0,1]
] as const;
const flowerFields = [
 ['flowerDiameter','Diâmetro da flor (m)',0.04,0.25],['flowersPerCluster','Flores por cacho',3,18],
 ['clusterSpread','Raio do cacho (m)',0.05,0.6],['clusterDepth','Profundidade do cacho',0.3,1.5],
 ['bloomOpening','Abertura da corola',0.15,1.2],['tubeRatio','Comprimento relativo do tubo',0.5,1.8],
 ['petalRuffle','Ondulação das pétalas',0,0.25],['cardBend','Dobra dos cards',0,0.4]
] as const;
const woodFields=[['rootFlare','Alargamento da base',0,1.4],['rootCount','Contrafortes radiais',3,9],['woodTwist','Torção da madeira',0,1],['branchVariation','Irregularidade dos galhos',0,1],['barkScale','Escala da casca (repetições/m)',0.5,3],['barkFissures','Fissuras da casca',0,1],['lichen','Líquens',0,1]] as const;
const fusionFields=[['rootLength','Comprimento das raízes (× raio)',1,6],['junctionBlend','Suavidade das junções',0,1],['woodResolution','Resolução volumétrica',48,112]] as const;
const crownFields=[['crownFill','Preenchimento interno',0,1],['crownLobes','Lobos da copa',2,9],['crownDepth','Profundidade vertical',0.55,1.5],['crownGap','Espaçamento dos cachos',0,1]] as const;
const materialFields=[['barkFibers','Fibras da casca',0,1],['barkWeathering','Envelhecimento da casca',0,1],['leafTransmission','Luz traseira das folhas',0,1],['flowerTransmission','Luz traseira das flores',0,1]] as const;
const ipeLabels:Record<OrnamentalPreset,string>={'ipe-yellow':'Ipê-amarelo','ipe-pink':'Ipê-rosa','ipe-purple':'Ipê-roxo','ipe-white':'Ipê-branco'};

function element<Type extends HTMLElement>(id:string):Type{
  const result=document.getElementById(id);
  if(!result)throw new Error('Controle ausente: '+id);
  return result as Type;
}

function markup(){
  return `<div class="tree-lab">
    <header><div class="nature-brand"><strong>PolyCraft Studio</strong><span> / Vegetação</span></div><nav aria-label="Categorias"><a href="./">Casas e prédios</a><a aria-current="page" href="?props=trees">Árvores</a><a href="?props=shrubs">Arbustos</a></nav><small>Nature Studio</small></header>
    <main class="tree-stage"><canvas id="tree-canvas" aria-label="Visualização tridimensional da árvore; use os botões de vista ou arraste para orbitar"></canvas>
      <nav class="tree-views" aria-label="Vistas da árvore">
        <button data-view="front">Frente</button><button data-view="side">Lado</button><button data-view="back">Costas</button><button data-view="top">Topo</button><button data-view="quarter">¾</button><button id="tree-focus-flowers" type="button">Cacho próximo</button><button id="tree-focus-wood" type="button">Tronco e raízes</button>
      </nav>
      <div class="tree-metrics" id="tree-metrics" aria-live="polite"></div></main>
    <aside><div class="nature-heading"><span>VEGETAÇÃO / ÁRVORES</span><h1>Inspetor de árvores</h1><p>Escolha um modelo e personalize sua geometria.</p></div>
      <form id="tree-form">
        <label>Gerador<select id="tree-version"><option value="10">V10 — materiais e luz vegetal</option><option value="9">V9 — copa e cachos</option><option value="8">V8 — madeira fundida</option><option value="7">V7 — madeira e copa orgânica</option><option value="6">V6 — atlas baked e LOD</option><option value="5">V5 — flores individuais</option><option value="4">V4 — ipês e casca PBR</option><option value="3">V3 — folhas e vento</option><option value="2">V2 — copas lobadas</option><option value="1">V1 — original</option></select></label>
        <label hidden>Forma legada<select id="tree-form-kind"><option value="tree">Árvore</option><option value="shrub">Arbusto legado</option></select></label><label>Estilo geométrico<select id="tree-art-style">${styleOptionsMarkup(treeStyles)}</select></label><div id="tree-model-cards" class="nature-catalog"></div>
        <label>Espécie<select id="tree-species"><option value="oak">Carvalho</option><option value="willow">Salgueiro</option><option value="maple">Bordo</option><option value="birch">Bétula</option>${ornamentalPresets.map(id=>`<option value="${id}">${ipeLabels[id]}</option>`).join('')}</select></label>
        <label>Seed<input id="tree-seed" maxlength="128" required autocomplete="off"></label>
        <label>Estação<select id="tree-season"><option value="spring">Primavera</option><option value="summer">Verão</option><option value="autumn">Outono</option><option value="winter">Inverno</option></select></label>
        <label>Idade<select id="tree-age"><option value="young">Jovem</option><option value="adult">Adulta</option><option value="old">Antiga</option></select></label>
        <label>Saúde<select id="tree-health"><option value="healthy">Saudável</option><option value="dry">Seca</option><option value="dead">Morta</option></select></label>
        <label>Detalhe<select id="tree-lod"><option value="0">LOD0 — próximo</option><option value="1">LOD1 — médio</option><option value="2">LOD2 — distante</option></select></label>
        ${fields.map(([key,label,min,max])=>`<label>${label}<input id="tree-${key}" type="number" min="${min}" max="${max}" step="any" required></label>`).join('')}
        <fieldset id="tree-v4-fields" class="tree-wind" style="grid-column:1/-1"><legend>Variedade e floração · V4+</legend>
          <label>Formato da copa<select id="tree-crown-shape"><option value="natural">Natural</option><option value="rounded">Arredondada</option><option value="columnar">Colunar</option><option value="open">Aberta</option><option value="spreading">Espalhada</option></select></label>
          <label>Estágio vegetal<select id="tree-bloom-stage"><option value="foliage">Folhagem</option><option value="buds">Botões florais</option><option value="bloom">Florada</option><option value="fading">Pós-florada</option><option value="bare">Sem folhas</option></select></label>
          ${advancedFields.map(([key,label,min,max])=>`<label>${label}<input id="tree-${key}" type="number" min="${min}" max="${max}" step="any" required></label>`).join('')}
        </fieldset>
        <fieldset id="tree-v5-fields" class="tree-wind" style="grid-column:1/-1"><legend>Flor individual · V5+</legend>
          <label>Representação<select id="tree-flower-model"><option value="hybrid">Híbrida</option><option value="cards">Cards individuais</option><option value="corolla">Corolas 3D</option><option value="baked">Cachos baked (V6)</option></select></label>
          <label id="tree-corolla-label">Fração 3D no híbrido<input id="tree-corollaFraction" type="number" min="0" max="1" step="any" value="0.15" required></label>
          ${flowerFields.map(([key,label,min,max])=>`<label>${label}<input id="tree-${key}" type="number" min="${min}" max="${max}" step="${key==='flowersPerCluster'?1:'any'}" required></label>`).join('')}
          <button id="tree-full-bloom" type="button">Ipê · Florada cheia (baked)</button>
        </fieldset>
        <fieldset id="tree-v7-fields" class="tree-wind" style="grid-column:1/-1"><legend>Madeira orgânica · V7</legend>
          ${woodFields.map(([key,label,min,max])=>`<label>${label}<input id="tree-${key}" type="number" min="${min}" max="${max}" step="${key==='rootCount'?1:'any'}" required></label>`).join('')}
        </fieldset>
        <fieldset id="tree-v8-fields" class="tree-wind" style="grid-column:1/-1"><legend>Fusão volumétrica · V8+</legend>
          ${fusionFields.map(([key,label,min,max])=>`<label>${label}<input id="tree-${key}" type="number" min="${min}" max="${max}" step="${key==='woodResolution'?1:'any'}" required></label>`).join('')}
        </fieldset>
        <fieldset id="tree-v9-fields" class="tree-wind" style="grid-column:1/-1"><legend>Arquitetura de copa · V9+</legend>
          ${crownFields.map(([key,label,min,max])=>`<label>${label}<input id="tree-${key}" type="number" min="${min}" max="${max}" step="${key==='crownLobes'?1:'any'}" required></label>`).join('')}
        </fieldset>
        <fieldset id="tree-v10-fields" class="tree-wind" style="grid-column:1/-1"><legend>Acabamento e luz · V10</legend>
          ${materialFields.map(([key,label,min,max])=>`<label>${label}<input id="tree-${key}" type="number" min="${min}" max="${max}" step="any" required></label>`).join('')}
        </fieldset>
        <fieldset id="tree-style-options" class="tree-wind"></fieldset><div class="nature-submit"><span class="nature-live">Atualização automática</span><button type="button" id="tree-random">Nova seed</button></div>
      </form>
      <fieldset id="tree-motion" class="tree-wind"><legend>Vento · V3–V10</legend><label><span>Intensidade <output id="wind-value">35%</output></span><input id="tree-wind" type="range" min="0" max="100" value="35"></label><label>Velocidade<input id="tree-wind-speed" type="range" min="0.25" max="3" step="0.05" value="1"></label><label>Direção (°)<input id="tree-wind-direction" type="range" min="0" max="360" value="30"></label><button id="tree-wind-toggle" type="button">Pausar vento</button></fieldset>
      <div id="tree-downloads" class="tree-export"><button id="tree-foliage-png">Atlas PNG</button><button id="tree-bark-png">Casca PNG</button><button id="tree-flower-png">Flores PNG</button><button id="tree-flower-normal-png">Normal floral PNG</button><button id="tree-flower-depth-png">Profundidade floral PNG</button><button id="tree-normal-png">Normal PNG</button><button id="tree-roughness-png">Roughness PNG</button><button id="tree-bark-height-png">Height da casca PNG</button><button id="tree-obj">Exportar OBJ</button><button id="tree-json">Receita JSON</button><label class="tree-import">Importar receita<input id="tree-import" type="file" accept=".json,application/json"></label></div>
      <p class="tree-note">OBJ estático inclui geometria, UVs e normais. Baixe os PNGs separadamente; MTL/GLB e vento exportável continuam pendentes.</p>
      <p id="tree-status" role="status" aria-live="polite"></p>
    </aside></div>`;
}

export function startTreeLab(){
  document.body.innerHTML=markup();
  const form=element<HTMLFormElement>('tree-form');
  const ids=(keys:readonly string[])=>keys.map(labelFor);
  organizeNatureInspector(element('tree-form').parentElement!,[
    {name:'Modelos',nodes:[natureNode('tree-model-cards'),...ids(['tree-species','tree-art-style','tree-seed','tree-version','tree-form-kind','tree-lod'])]},
    {name:'Geometria',nodes:[...ids(fields.map(([key])=>'tree-'+key)),natureNode('tree-v7-fields'),natureNode('tree-v8-fields'),natureNode('tree-v9-fields')]},
    {name:'Aparência',nodes:[...ids(['tree-season','tree-age','tree-health']),natureNode('tree-v4-fields'),natureNode('tree-v5-fields'),natureNode('tree-v10-fields'),natureNode('tree-style-options')]},
    {name:'Cena / Exportar',nodes:[natureNode('tree-motion'),natureNode('tree-downloads')]}
  ]);
  const styleControls=bindStyleControls(element('tree-style-options'));
  const syncSliders=bindNumericSliders(form);
  let lastStylizedVersion:TreeRecipe['generatorVersion']=10;
  const versionLabel=labelFor('tree-version'),versionDetails=document.createElement('details'),versionSummary=document.createElement('summary');versionDetails.className='nature-advanced';versionSummary.textContent='Versão técnica do gerador';versionLabel.before(versionDetails);versionDetails.append(versionSummary,versionLabel);
  labelFor('tree-species').hidden=true;
  for(const [id,title] of [['tree-v7-fields','Madeira orgânica'],['tree-v8-fields','Fusão volumétrica'],['tree-v9-fields','Arquitetura de copa'],['tree-v5-fields','Flor individual'],['tree-v10-fields','Acabamento e luz']] as const){
    const node=element(id),details=document.createElement('details'),summary=document.createElement('summary');details.className='nature-advanced';summary.textContent=title;node.before(details);details.append(summary,node);
  }
  // Export buttons are not submit buttons now that they live in the form.
  form.querySelectorAll<HTMLButtonElement>('.tree-export button').forEach(button=>button.type='button');
  const submitBar=form.querySelector<HTMLElement>('.nature-submit');if(submitBar)form.append(submitBar);
  const catalog=element('tree-model-cards');
  const modelNames:Record<string,string>={oak:'Carvalho',willow:'Salgueiro',maple:'Bordo',birch:'Bétula',...ipeLabels};
  for(const [key,name] of Object.entries(modelNames)){
    const button=document.createElement('button');button.type='button';button.dataset.model=key;button.className='nature-preset';
    const art=document.createElement('span');art.className='nature-preset-art '+key;art.setAttribute('aria-hidden','true');
    const trunk=document.createElement('i');art.append(trunk);button.append(art,document.createTextNode(name));catalog.append(button);
    button.addEventListener('click',()=>{const selector=element<HTMLSelectElement>('tree-species');selector.value=key;selector.dispatchEvent(new Event('change'));});
  }
  document.title='PolyCraft · Laboratório de natureza';
  let recipe=createTreeRecipe();
  let asset:ReturnType<typeof generateDeciduousTree>|undefined;
  let calls=0;
  let cachedBake:{key:string;maps:BakedFlowerMaps}|undefined;
  function floralBake(value:TreeRecipe){
    const p=value.parameters,key=JSON.stringify([value.seed,p.ornamental,p.form,p.bloomStage,p.flowerDiameter,p.flowerScale,p.flowersPerCluster,p.clusterSpread,p.clusterDepth,p.bloomOpening,p.tubeRatio,p.petalRuffle]);
    if(cachedBake?.key!==key)cachedBake={key,maps:bakeFlowerMaps(createBakeSources(value))};
    return cachedBake.maps;
  }
  function bakedCanvas(maps:BakedFlowerMaps,kind:'albedo'|'normal'|'depth'){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=maps.size;
    const context=canvas.getContext('2d');if(!context)throw new Error('Canvas indisponível.');
    const image=context.createImageData(maps.size,maps.size);image.data.set(maps[kind]);context.putImageData(image,0,0);return canvas;
  }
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
    element<HTMLSelectElement>('tree-art-style').value=value.style;
    styleControls.show(value.style,value.styleOptions);
    versionDetails.hidden=value.style!=='faceted';
    if(value.style==='faceted')lastStylizedVersion=value.generatorVersion;
    for(const card of catalog.querySelectorAll<HTMLButtonElement>('[data-model]')){card.setAttribute('aria-pressed',String(card.dataset.model===(p.ornamental??p.species)));card.disabled=value.generatorVersion<4&&!!card.dataset.model?.startsWith('ipe-');}
    const legacy=labelFor('tree-form-kind');legacy.hidden=p.form!=='shrub';
    element<HTMLSelectElement>('tree-art-style').disabled=p.form==='shrub';
    element<HTMLSelectElement>('tree-form-kind').value=p.form??'tree';
    element<HTMLSelectElement>('tree-form-kind').disabled=value.generatorVersion<3||!!p.ornamental;
    element<HTMLFieldSetElement>('tree-v4-fields').disabled=value.generatorVersion<4;
    element('tree-v4-fields').hidden=value.generatorVersion<4;
    for(const option of element<HTMLSelectElement>('tree-species').options){if(option.value.startsWith('ipe-'))option.disabled=value.generatorVersion<4;}
    element<HTMLSelectElement>('tree-crown-shape').value=p.crownShape??vegetationDefaults.crownShape;
    element<HTMLSelectElement>('tree-bloom-stage').value=p.bloomStage??(p.ornamental?'bloom':'foliage');
    for(const [key] of advancedFields)element<HTMLInputElement>('tree-'+key).value=String(p[key]??vegetationDefaults[key]);
    element<HTMLFieldSetElement>('tree-v5-fields').disabled=value.generatorVersion<5;
    element('tree-v5-fields').hidden=value.generatorVersion<5;
    element<HTMLSelectElement>('tree-flower-model').value=p.flowerModel??flowerDefaultsV5.flowerModel;
    const fraction=element<HTMLInputElement>('tree-corollaFraction');fraction.disabled=value.generatorVersion<6;fraction.value=String(p.corollaFraction??0.15);
    element('tree-corolla-label').hidden=value.generatorVersion<6;
    element<HTMLButtonElement>('tree-full-bloom').disabled=value.generatorVersion<6||!p.ornamental;
    for(const option of element<HTMLSelectElement>('tree-flower-model').options)if(option.value==='baked')option.disabled=value.generatorVersion<6;
    for(const id of ['tree-flower-normal-png','tree-flower-depth-png'])element<HTMLButtonElement>(id).disabled=value.generatorVersion<6;
    for(const [key] of flowerFields)element<HTMLInputElement>('tree-'+key).value=String(p[key]??flowerDefaultsV5[key]);
    element<HTMLFieldSetElement>('tree-v7-fields').disabled=value.generatorVersion<7;
    element('tree-v7-fields').hidden=value.generatorVersion<7;
    element<HTMLButtonElement>('tree-bark-height-png').disabled=value.generatorVersion<7;
    for(const [key] of woodFields)element<HTMLInputElement>('tree-'+key).value=String(p[key]??woodDefaultsV7[key]);
    for(const [version,controls,defaults] of [[8,fusionFields,fusionDefaultsV8],[9,crownFields,crownDefaultsV9],[10,materialFields,materialDefaultsV10]] as const){
      const fieldset=element<HTMLFieldSetElement>('tree-v'+version+'-fields');fieldset.disabled=value.generatorVersion<version;fieldset.hidden=fieldset.disabled;
      for(const [key] of controls)element<HTMLInputElement>('tree-'+key).value=String(p[key]??(defaults as Record<string,number>)[key]);
    }
    if(value.style!=='faceted')for(const id of ['tree-v7-fields','tree-v8-fields','tree-v9-fields','tree-v10-fields','tree-v5-fields']){const node=element<HTMLFieldSetElement>(id);node.hidden=true;node.disabled=true;}
    for(const key of ['barkRelief','moss']){const label=labelFor('tree-'+key);label.hidden=value.style!=='faceted';}
    labelFor('tree-leafScale').hidden=value.style==='low-poly'||value.style==='voxel';
    element<HTMLButtonElement>('tree-focus-flowers').disabled=value.style!=='faceted'||value.generatorVersion<5;
    for(const button of element('tree-downloads').querySelectorAll<HTMLButtonElement>('button'))if(!['tree-obj','tree-json'].includes(button.id)){button.hidden=value.style!=='faceted';}
    element<HTMLInputElement>('tree-height').min=p.form==='shrub'?'0.5':'1.5';
    element<HTMLSelectElement>('tree-species').value=p.ornamental??p.species;
    element<HTMLInputElement>('tree-seed').value=value.seed;
    element<HTMLSelectElement>('tree-season').value=p.season;
    element<HTMLSelectElement>('tree-age').value=p.age;
    element<HTMLSelectElement>('tree-health').value=p.health;
    element<HTMLSelectElement>('tree-lod').value=String(value.lod);
    for(const [key] of fields)element<HTMLInputElement>('tree-'+key).value=String(p[key]);
    syncSliders();
  }
  function readControls(){
    const version=Number(element<HTMLSelectElement>('tree-version').value),selection=element<HTMLSelectElement>('tree-species').value;
    const ornamental=selection.startsWith('ipe-')?selection:undefined;
    const parameters=Object.fromEntries(fields.map(([key])=>[key,element<HTMLInputElement>('tree-'+key).valueAsNumber]));
    const radiusInput=element<HTMLInputElement>('tree-trunkRadius'),limit=parameters.height!*0.12;
    if(parameters.trunkRadius!>limit){parameters.trunkRadius=Math.max(0.06,Math.floor(limit*1000)/1000);radiusInput.value=String(parameters.trunkRadius);}
    radiusInput.max=String(Math.min(0.9,limit));
    const advanced=version>=4?{...Object.fromEntries(advancedFields.map(([key])=>[key,element<HTMLInputElement>('tree-'+key).valueAsNumber])),crownShape:element<HTMLSelectElement>('tree-crown-shape').value,bloomStage:element<HTMLSelectElement>('tree-bloom-stage').value,...(ornamental?{ornamental}:{})}:{};
    const floral=version>=5?{...Object.fromEntries(flowerFields.map(([key])=>[key,element<HTMLInputElement>('tree-'+key).valueAsNumber])),flowerModel:version===5&&element<HTMLSelectElement>('tree-flower-model').value==='baked'?'hybrid':element<HTMLSelectElement>('tree-flower-model').value,...(version>=6?{corollaFraction:element<HTMLInputElement>('tree-corollaFraction').valueAsNumber}:{})}:{};
    const wood=version>=7?Object.fromEntries(woodFields.map(([key])=>[key,element<HTMLInputElement>('tree-'+key).valueAsNumber])):{};
    const newer=Object.fromEntries(([...fusionFields.map(f=>[8,f[0]] as const),...crownFields.map(f=>[9,f[0]] as const),...materialFields.map(f=>[10,f[0]] as const)]).filter(([required])=>version>=required).map(([,key])=>[key,element<HTMLInputElement>('tree-'+key).valueAsNumber]));
    const style=version===10?element<HTMLSelectElement>('tree-art-style').value as TreeStyle:'faceted';
    return parseTreeRecipe({...recipe,style,styleOptions:style==='faceted'?undefined:styleControls.read(),generatorVersion:Number(element<HTMLSelectElement>('tree-version').value),seed:element<HTMLInputElement>('tree-seed').value,lod:Number(element<HTMLSelectElement>('tree-lod').value),
      parameters:{...parameters,...advanced,...floral,...wood,...newer,...(version>=3&&element<HTMLSelectElement>('tree-form-kind').value==='shrub'&&!ornamental?{form:'shrub'}:{}),species:ornamental?'oak':selection,season:element<HTMLSelectElement>('tree-season').value,
        age:element<HTMLSelectElement>('tree-age').value,health:element<HTMLSelectElement>('tree-health').value}});
  }
  let cachedBark:{key:string;maps:BarkPixels}|undefined;
  function barkBake(value:TreeRecipe){
    const p=value.parameters,key=JSON.stringify([p.species,!!p.ornamental,p.age,p.health,p.barkRelief,p.barkFissures,p.moss,p.lichen,value.generatorVersion>=10,p.barkFibers,p.barkWeathering]);
    if(cachedBark?.key!==key)cachedBark={key,maps:generateBarkPixelsV7(p,1024,value.generatorVersion>=10)};
    return cachedBark.maps;
  }
  function pixelCanvas(size:number,data:Uint8ClampedArray){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    const context=canvas.getContext('2d');if(!context)throw new Error('Canvas indisponível.');
    const image=context.createImageData(size,size);image.data.set(data);context.putImageData(image,0,0);return canvas;
  }
  function render(next:TreeRecipe){
    live.cancel();
    if(asset&&JSON.stringify(recipe)===JSON.stringify(next))return;
    if(asset&&materialOnlyEdit(recipe,next)){refreshArtMaterials(asset.group,next.style,next.styleOptions);asset.recipe=next;recipe=next;viewport.redraw();return;}
    const barkMaps=next.style==='faceted'&&next.generatorVersion>=4&&next.generatorVersion<7?createBarkMapsV4(next.parameters):undefined;
    const generated=generateDeciduousTree(next,kind=>{
      if(next.generatorVersion>=7&&(kind==='bark'||kind==='normal'||kind==='roughness')){
        const maps=barkBake(next),key=kind==='bark'?'albedo':kind;
        const texture=new Three.DataTexture(new Uint8Array(maps[key]),maps.size,maps.size,Three.RGBAFormat);
        texture.flipY=true;texture.encoding=kind==='bark'?Three.sRGBEncoding:Three.LinearEncoding;
        texture.wrapS=texture.wrapT=Three.RepeatWrapping;texture.magFilter=Three.LinearFilter;texture.minFilter=Three.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;
        return texture;
      }
      if(next.generatorVersion>=6&&(kind==='flowers'||kind==='flowerNormal')){
        const maps=floralBake(next),data=kind==='flowers'?maps.albedo:maps.normal;
        const texture=new Three.DataTexture(new Uint8Array(data),maps.size,maps.size,Three.RGBAFormat);
        texture.flipY=true;texture.encoding=kind==='flowers'?Three.sRGBEncoding:Three.LinearEncoding;
        texture.magFilter=Three.LinearFilter;texture.minFilter=Three.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;
        return texture;
      }
      let image:HTMLCanvasElement|undefined;
      if(kind==='foliage')image=next.generatorVersion>=4?createFoliageAtlasV4(next.parameters):createFoliageAtlas(next.parameters);
      else if(kind==='flowers')image=next.generatorVersion===5?createSingleFlowerAtlasV5(next.parameters):createFlowerAtlasV4(next.parameters);
      else if(kind==='bark')image=barkMaps?.albedo??createBarkTexture(next.parameters);
      else if(kind==='normal')image=barkMaps?.normal;
      else if(kind==='roughness')image=barkMaps?.roughness;
      if(!image)return undefined;
      const texture=new Three.CanvasTexture(image);
      texture.encoding=kind==='normal'||kind==='roughness'?Three.LinearEncoding:Three.sRGBEncoding;texture.anisotropy=4;
      texture.wrapS=texture.wrapT=kind==='foliage'||kind==='flowers'?Three.ClampToEdgeWrapping:Three.RepeatWrapping;
      return texture;
    });
    const preserve=!!asset&&recipe.parameters.species===next.parameters.species&&recipe.parameters.ornamental===next.parameters.ornamental;
    viewport.setAsset(generated,preserve);asset=generated;recipe=next;setControls(recipe);updateMetrics();updateWind();
    status.textContent=(styleNames[recipe.style]+' · V')+recipe.generatorVersion+' gerada com seed '+recipe.seed+'.'+(generated.flowerStats?' '+generated.flowerStats.flowerCount+' flores, '+generated.flowerStats.clusterCount+' cachos, '+generated.flowerStats.corollaCount+' corolas 3D.':'')+(generated.flowerStats&&'bakedClusters' in generated.flowerStats?' '+generated.flowerStats.bakedClusters+' cachos baked.':'');
  }
  function submit(){
    try{render(readControls());}catch(error){status.textContent=error instanceof Error?error.message:'Não foi possível gerar a árvore.';}
  }
  const live=bindLiveVegetation(form,submit,target=>['tree-version','tree-art-style','tree-species','tree-form-kind','tree-flower-model','tree-wind','tree-wind-speed','tree-wind-direction','tree-import'].includes(target.id));
  element<HTMLSelectElement>('tree-version').addEventListener('change',()=>{
    const version=Number(element<HTMLSelectElement>('tree-version').value);
    if((version<3&&recipe.parameters.form==='shrub')||(version<4&&recipe.parameters.ornamental)){
      const species=recipe.parameters.species;
      setControls({...recipe,style:'faceted',styleOptions:undefined,generatorVersion:version as TreeRecipe['generatorVersion'],parameters:{...treePresets[species]}});
    }
    submit();
  });
  element<HTMLSelectElement>('tree-art-style').addEventListener('change',()=>{const style=element<HTMLSelectElement>('tree-art-style').value as TreeStyle;element<HTMLSelectElement>('tree-version').value=String(style!=='faceted'?10:recipe.parameters.ornamental?Math.max(4,lastStylizedVersion):lastStylizedVersion);styleControls.show(style,undefined,true);submit();});
  element<HTMLSelectElement>('tree-flower-model').addEventListener('change',submit);
  element('tree-full-bloom').addEventListener('click',()=>{
    try{
      const next=readControls();if(next.generatorVersion<6||!next.parameters.ornamental)return;
      const p=next.parameters;
      render(parseTreeRecipe({...next,lod:0,parameters:{...p,bloomStage:'bloom',flowerModel:'baked',crownShape:'rounded',density:1,branchStart:0.40,branchSpread:0.85,leafDensity:0.10,flowerDensity:1,flowerScale:1.35,flowerDiameter:0.19,flowersPerCluster:16,clusterSpread:0.24,clusterDepth:0.72}}));
    }catch(error){status.textContent=error instanceof Error?error.message:'Não foi possível aplicar a florada.';}
  });
  element<HTMLSelectElement>('tree-form-kind').addEventListener('change',()=>{
    const isShrub=element<HTMLSelectElement>('tree-form-kind').value==='shrub';
    if(isShrub){setControls({...recipe,generatorVersion:recipe.generatorVersion>=4?recipe.generatorVersion:3,parameters:{...treePresets[recipe.parameters.species],form:'shrub',height:1.45,trunkRadius:0.075,crownWidth:1.1,density:0.94,rootExposure:0}});}
    else{setControls({...recipe,generatorVersion:recipe.generatorVersion>=4?recipe.generatorVersion:3,parameters:{...treePresets[recipe.parameters.species]}});}
    submit();
  });
  for(const id of ['tree-wind','tree-wind-speed','tree-wind-direction'])element(id).addEventListener('input',updateWind);
  element('tree-wind-toggle').addEventListener('click',()=>{windPaused=!windPaused;updateWind();});
  function downloadTexture(kind:'foliage'|'bark'|'flowers'|'normal'|'roughness'){
    const p=recipe.parameters;
    if((kind==='normal'||kind==='roughness'||kind==='flowers')&&recipe.generatorVersion<4){status.textContent='Selecione V4 ou posterior para este mapa.';return;}
    const barkKind=kind==='bark'||kind==='normal'||kind==='roughness';
    const v7=recipe.generatorVersion>=7&&barkKind?barkBake(recipe):undefined;
    const maps=recipe.generatorVersion>=4&&!v7&&barkKind?createBarkMapsV4(p):undefined;
    const image=v7?pixelCanvas(v7.size,v7[kind==='bark'?'albedo':kind as 'normal'|'roughness']):kind==='foliage'?(recipe.generatorVersion>=4?createFoliageAtlasV4(p):createFoliageAtlas(p)):kind==='flowers'?(recipe.generatorVersion>=6?bakedCanvas(floralBake(recipe),'albedo'):recipe.generatorVersion===5?createSingleFlowerAtlasV5(p):createFlowerAtlasV4(p)):kind==='normal'?maps!.normal:kind==='roughness'?maps!.roughness:maps?.albedo??createBarkTexture(p);
    image.toBlob(blob=>{if(!blob){status.textContent='Falha ao gerar PNG.';return;}const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='polycraft-'+(recipe.parameters.ornamental??recipe.parameters.species)+'-'+kind+'.png';link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');
  }
  for(const [id,kind] of [['tree-flower-normal-png','normal'],['tree-flower-depth-png','depth']] as const)element(id).addEventListener('click',()=>{
    if(recipe.generatorVersion<6)return;
    const image=bakedCanvas(floralBake(recipe),kind);image.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='polycraft-flower-'+kind+'.png';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');
  });
  element('tree-bark-height-png').addEventListener('click',()=>{
    if(recipe.generatorVersion<7)return;const maps=barkBake(recipe);pixelCanvas(maps.size,maps.height).toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='polycraft-bark-height.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'image/png');
  });
  element('tree-focus-wood').addEventListener('click',()=>viewport.focusWood());
  element('tree-foliage-png').addEventListener('click',()=>downloadTexture('foliage'));
  element('tree-bark-png').addEventListener('click',()=>downloadTexture('bark'));
  for(const kind of ['flowers','normal','roughness'] as const)element('tree-'+(kind==='flowers'?'flower':kind)+'-png').addEventListener('click',()=>downloadTexture(kind));
  element<HTMLSelectElement>('tree-species').addEventListener('change',()=>{
    const selection=element<HTMLSelectElement>('tree-species').value;
    const ornamental=ornamentalPresets.find(id=>id===selection);
    if(ornamental){
      setControls({...recipe,generatorVersion:recipe.generatorVersion>=5?recipe.generatorVersion:4,seed:element<HTMLInputElement>('tree-seed').value,parameters:{...treePresets.oak,ornamental,bloomStage:'bloom',height:6.2,trunkRadius:0.28,crownWidth:1.10,rootExposure:0.30,branchStart:0.43,flowerDensity:1,flowerScale:1.2,leafDensity:0.85,...(recipe.generatorVersion>=5?{flowerDiameter:0.17,clusterSpread:0.18,clusterDepth:0.65}: {}),...(recipe.generatorVersion>=6?{flowersPerCluster:10,clusterSpread:0.20,clusterDepth:0.85,corollaFraction:0.15}: {})}});
      submit();return;
    }
    const species=selection as TreeSpecies;
    const preset=treePresets[species];if(!preset)return;
    setControls({...recipe,seed:element<HTMLInputElement>('tree-seed').value,parameters:recipe.parameters.form==='shrub'?{...preset,form:'shrub',height:1.45,trunkRadius:0.075,crownWidth:1.1,density:0.94,rootExposure:0}:{...preset}});submit();
  });
  element('tree-random').addEventListener('click',()=>{
    const values=crypto.getRandomValues(new Uint32Array(2));
    element<HTMLInputElement>('tree-seed').value='PC-'+values[0]!.toString(36).toUpperCase()+'-'+values[1]!.toString(36).toUpperCase();
    submit();
  });
  element('tree-focus-flowers').addEventListener('click',()=>{if(!viewport.focusFlowers())status.textContent='Gere uma árvore V5 ou posterior em florada para aproximar um cacho.';});
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(button=>button.addEventListener('click',()=>viewport.view(button.dataset.view as TreeView)));
  element('tree-obj').addEventListener('click',()=>{live.flush();if(asset){asset.setWind(0,0,0);downloadFile(serializeAssetObject(asset.group),'text/plain','polycraft-tree.obj');}});
  element('tree-json').addEventListener('click',()=>{live.flush();downloadFile(serializeTreeRecipe(recipe),'application/json','polycraft-tree.json');});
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
