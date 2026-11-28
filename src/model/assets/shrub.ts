import { shrubArtStyles,parseStyleOptions } from './vegetation-style';
import type { ShrubArtStyle,StyleOptions } from './vegetation-style';
import type { AssetLod } from './tree';
export const shrubTypes=['round','spreading','upright','hedge','azalea','hydrangea'] as const;
export const shrubStyles=shrubArtStyles;
export type ShrubType=typeof shrubTypes[number];
export type ShrubStyle=ShrubArtStyle;
export interface ShrubParameters {
  type:ShrubType;height:number;width:number;depth:number;stemCount:number;density:number;leafSize:number;irregularity:number;
  flowerDensity:number;flowerSize:number;flowerColor:string;leafColor:string;stage:'foliage'|'bloom'|'bare';
}
export type ShrubFoliageMode='individual'|'hybrid';
export const supportsShrubSprays=(style:ShrubStyle)=>style==='stylized'||style==='hand-painted'||style==='retro-ps1';
export interface ShrubRefinement {baseFill:number;crownFill:number;detail:'adaptive'|'high'}
export interface ShrubRecipe {refinement?:ShrubRefinement;foliageMode?:ShrubFoliageMode;generatorId:'shrub';generatorVersion:1|2|3;boxwood?:BoxwoodOptions;botany?:BoxwoodOptions;category:'vegetation';style:ShrubStyle;styleOptions?:StyleOptions;seed:string;lod:AssetLod;parameters:ShrubParameters;}
export const shrubNames:Record<ShrubType,string>={round:'Arredondado',spreading:'Rasteiro',upright:'Vertical',hedge:'Cerca viva',azalea:'Azaleia',hydrangea:'Hortênsia'};
const base:ShrubParameters={type:'round',height:1,width:1.55,depth:1.3,stemCount:7,density:0.85,leafSize:0.13,irregularity:0.4,flowerDensity:0.6,flowerSize:0.12,flowerColor:'#e87ca8',leafColor:'#65974d',stage:'foliage'};
export function createShrubRecipe(type:ShrubType='round',seed='PC-SHRUB-001',style:ShrubStyle='cartoon'):ShrubRecipe{
  const variations:Record<ShrubType,Partial<ShrubParameters>>={round:{},spreading:{height:0.55,width:2.1,depth:1.6},upright:{height:1.8,width:0.85,depth:0.85,stemCount:9},hedge:{height:1.2,width:2,depth:0.8,irregularity:0.12},azalea:{stage:'bloom',flowerDensity:0.85,flowerColor:'#e4669c'},hydrangea:{stage:'bloom',flowerDensity:0.7,flowerSize:0.16,flowerColor:'#829bdf',leafSize:0.19}};
  return {generatorId:'shrub',generatorVersion:1,category:'vegetation',style,seed,lod:0,parameters:{...base,...variations[type],type}};
}
export const boxwoodFields=[['branchLevels','Níveis de ramificação',1,3,3],['branchAngle','Abertura dos ramos (°)',20,75,48],['baseSpread','Dispersão basal',0.05,0.45,0.19],['internode','Entrenó (m)',0.015,0.09,0.035],['leafWidthRatio','Largura relativa da folha',0.35,0.85,0.57],['leafCurl','Curvatura foliar',0,1,0.40],['leafGloss','Brilho das folhas',0,1,0.35]] as const;
export type BoxwoodOptions={ [K in typeof boxwoodFields[number][0]]:number };
export const boxwoodDefaults=Object.fromEntries(boxwoodFields.map(([key,,,,value])=>[key,value])) as BoxwoodOptions;
export function createBoxwoodRecipe(seed='PC-BOXWOOD-002'):ShrubRecipe {
  return {...createShrubRecipe('round',seed,'stylized'),generatorVersion:2,boxwood:{...boxwoodDefaults},parameters:{...createShrubRecipe('round',seed,'stylized').parameters,height:0.9,width:1.15,depth:1.05,stemCount:9,density:0.94,leafSize:0.055,leafColor:'#648e38'}};
}
/** New recipes use the botanical generator; historical V1/V2 recipes are unchanged. */
export const shrubBaseFill:Record<ShrubType,number>={round:.75,spreading:.85,upright:.55,hedge:.90,azalea:.65,hydrangea:.45};
export function createBotanicalShrubRecipe(type:ShrubType='round',seed='PC-SHRUB-003',style:ShrubStyle='stylized'):ShrubRecipe{
  const old=createShrubRecipe(type,seed,style);
  const presets:Record<ShrubType,{parameters:Partial<ShrubParameters>;botany:Partial<BoxwoodOptions>}>={
    round:{parameters:{height:.9,width:1.15,depth:1.05,stemCount:9,leafSize:.055,density:.94,leafColor:'#648e38'},botany:{branchLevels:3}},
    spreading:{parameters:{height:.42,width:1.9,depth:1.4,stemCount:8,leafSize:.065,leafColor:'#5c844a'},botany:{branchAngle:68,baseSpread:.34,branchLevels:2,internode:.045,leafWidthRatio:.38}},
    upright:{parameters:{height:1.6,width:.8,depth:.78,stemCount:8,leafSize:.085,leafColor:'#54813d'},botany:{branchAngle:27,branchLevels:2,internode:.05,leafWidthRatio:.46}},
    hedge:{parameters:{height:1.1,width:2,depth:.75,stemCount:12,leafSize:.07,density:1,leafColor:'#5f893f'},botany:{branchAngle:55,baseSpread:.28,branchLevels:3,internode:.04}},
    azalea:{parameters:{height:.85,width:1.4,depth:1.25,stemCount:8,leafSize:.072,leafColor:'#547c3e',flowerSize:.10,flowerDensity:.8},botany:{branchLevels:2,branchAngle:55,internode:.045,leafWidthRatio:.46}},
    hydrangea:{parameters:{height:1.05,width:1.35,depth:1.3,stemCount:9,leafSize:.16,leafColor:'#54834b',flowerSize:.22,flowerDensity:.8},botany:{branchLevels:2,branchAngle:36,internode:.085,leafWidthRatio:.80,leafCurl:.55}}
  };
  const preset=presets[type];return {...old,generatorVersion:3,foliageMode:'hybrid',refinement:{baseFill:shrubBaseFill[type],crownFill:.65,detail:'adaptive'},botany:{...boxwoodDefaults,...preset.botany},parameters:{...old.parameters,...preset.parameters}};
}
export const shrubFields=[['height','Altura (m)',0.25,3],['width','Largura (m)',0.3,4],['depth','Profundidade (m)',0.3,4],['stemCount','Hastes',3,16],['density','Densidade',0.2,1],['leafSize','Tamanho da folha (m)',0.04,0.35],['irregularity','Irregularidade',0,1],['flowerDensity','Densidade floral',0,1],['flowerSize','Tamanho floral (m)',0.04,0.3]] as const;
function isShrubStyle(v:unknown):v is ShrubStyle{return shrubStyles.some(style=>style===v);}
function record(v:unknown):v is Record<string,unknown>{return typeof v==='object'&&v!==null&&!Array.isArray(v);}
export function parseShrubRecipe(value:unknown):ShrubRecipe{
  if(!record(value)||value.generatorId!=='shrub'||(value.generatorVersion!==1&&value.generatorVersion!==2&&value.generatorVersion!==3)||value.category!=='vegetation'||!isShrubStyle(value.style)||typeof value.seed!=='string'||!value.seed.trim()||value.seed.length>128||(value.lod!==0&&value.lod!==1&&value.lod!==2)||!record(value.parameters))throw new Error('Receita de arbusto inválida.');
  const p=value.parameters,type=shrubTypes.find(t=>t===p.type);
  if(!type||(p.stage!=='foliage'&&p.stage!=='bloom'&&p.stage!=='bare')||typeof p.flowerColor!=='string'||!/^#[0-9a-f]{6}$/i.test(p.flowerColor)||typeof p.leafColor!=='string'||!/^#[0-9a-f]{6}$/i.test(p.leafColor))throw new Error('Tipo ou aparência inválida.');
  const params:ShrubParameters={...createShrubRecipe(type).parameters,stage:p.stage,flowerColor:p.flowerColor,leafColor:p.leafColor};
  for(const [key,,min,max] of shrubFields){const n=p[key];if(typeof n!=='number'||!Number.isFinite(n)||n<(value.generatorVersion>=2&&key==='density'?0:value.generatorVersion>=2&&key==='leafSize'?0.012:min)||n>max||(key==='stemCount'&&!Number.isInteger(n)))throw new Error('Parâmetro de arbusto inválido: '+key);params[key]=n;}
  let boxwood:BoxwoodOptions|undefined;
  if(value.generatorVersion===2){
    if(value.style!=='stylized'||type!=='round'||p.stage==='bloom')throw new Error('V2 experimental disponível para buxinho Stylized, sem florada.');
    if(!record(value.boxwood))throw new Error('Configuração de buxinho ausente.');
    const input=value.boxwood;boxwood={...boxwoodDefaults};
    for(const [key,,min,max] of boxwoodFields){const n=input[key];if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max||(key==='branchLevels'&&!Number.isInteger(n)))throw new Error('Parâmetro de buxinho inválido: '+key);boxwood[key]=n;}
  }
  let botany:BoxwoodOptions|undefined;
  if(value.generatorVersion===3){
    if(p.stage==='bloom'&&type!=='azalea'&&type!=='hydrangea')throw new Error('Florada disponível para azaleia e hortênsia na V3.');
    if(!record(value.botany))throw new Error('Configuração botânica ausente.');
    botany={...boxwoodDefaults};
    for(const [key,,min,max] of boxwoodFields){const n=value.botany[key];if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max||(key==='branchLevels'&&!Number.isInteger(n)))throw new Error('Parâmetro botânico inválido: '+key);botany[key]=n;}
  }
  const foliageMode=value.foliageMode;
  if(foliageMode!==undefined&&(value.generatorVersion!==3||(foliageMode!=='individual'&&foliageMode!=='hybrid')))throw new Error('Representação de folhagem inválida.');
  let refinement:ShrubRefinement|undefined;
  if(value.refinement!==undefined){
    if(value.generatorVersion!==3||!record(value.refinement))throw new Error('Refinamento de arbusto inválido.');
    const {baseFill,crownFill,detail}=value.refinement;
    if(typeof baseFill!=='number'||!Number.isFinite(baseFill)||baseFill<0||baseFill>1||typeof crownFill!=='number'||!Number.isFinite(crownFill)||crownFill<0||crownFill>1||(detail!=='adaptive'&&detail!=='high'))throw new Error('Preenchimento ou detalhe inválido.');
    refinement={baseFill,crownFill,detail};
  }
  const styleOptions=parseStyleOptions(value.style,value.styleOptions);
  return {generatorId:'shrub',generatorVersion:value.generatorVersion,...(boxwood?{boxwood}:{}),...(botany?{botany}:{}),...(foliageMode===undefined?{}:{foliageMode}),...(refinement?{refinement}:{}),category:'vegetation',style:value.style,...(styleOptions===undefined?{}:{styleOptions}),seed:value.seed,lod:value.lod,parameters:params};
}
