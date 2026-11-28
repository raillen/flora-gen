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
export interface ShrubRecipe {generatorId:'shrub';generatorVersion:1;category:'vegetation';style:ShrubStyle;styleOptions?:StyleOptions;seed:string;lod:AssetLod;parameters:ShrubParameters;}
export const shrubNames:Record<ShrubType,string>={round:'Arredondado',spreading:'Rasteiro',upright:'Vertical',hedge:'Cerca viva',azalea:'Azaleia',hydrangea:'Hortênsia'};
const base:ShrubParameters={type:'round',height:1,width:1.55,depth:1.3,stemCount:7,density:0.85,leafSize:0.13,irregularity:0.4,flowerDensity:0.6,flowerSize:0.12,flowerColor:'#e87ca8',leafColor:'#65974d',stage:'foliage'};
export function createShrubRecipe(type:ShrubType='round',seed='PC-SHRUB-001',style:ShrubStyle='cartoon'):ShrubRecipe{
  const variations:Record<ShrubType,Partial<ShrubParameters>>={round:{},spreading:{height:0.55,width:2.1,depth:1.6},upright:{height:1.8,width:0.85,depth:0.85,stemCount:9},hedge:{height:1.2,width:2,depth:0.8,irregularity:0.12},azalea:{stage:'bloom',flowerDensity:0.85,flowerColor:'#e4669c'},hydrangea:{stage:'bloom',flowerDensity:0.7,flowerSize:0.16,flowerColor:'#829bdf',leafSize:0.19}};
  return {generatorId:'shrub',generatorVersion:1,category:'vegetation',style,seed,lod:0,parameters:{...base,...variations[type],type}};
}
export const shrubFields=[['height','Altura (m)',0.25,3],['width','Largura (m)',0.3,4],['depth','Profundidade (m)',0.3,4],['stemCount','Hastes',3,16],['density','Densidade',0.2,1],['leafSize','Tamanho da folha (m)',0.04,0.35],['irregularity','Irregularidade',0,1],['flowerDensity','Densidade floral',0,1],['flowerSize','Tamanho floral (m)',0.04,0.3]] as const;
function isShrubStyle(v:unknown):v is ShrubStyle{return shrubStyles.some(style=>style===v);}
function record(v:unknown):v is Record<string,unknown>{return typeof v==='object'&&v!==null&&!Array.isArray(v);}
export function parseShrubRecipe(value:unknown):ShrubRecipe{
  if(!record(value)||value.generatorId!=='shrub'||value.generatorVersion!==1||value.category!=='vegetation'||!isShrubStyle(value.style)||typeof value.seed!=='string'||!value.seed.trim()||value.seed.length>128||(value.lod!==0&&value.lod!==1&&value.lod!==2)||!record(value.parameters))throw new Error('Receita de arbusto inválida.');
  const p=value.parameters,type=shrubTypes.find(t=>t===p.type);
  if(!type||(p.stage!=='foliage'&&p.stage!=='bloom'&&p.stage!=='bare')||typeof p.flowerColor!=='string'||!/^#[0-9a-f]{6}$/i.test(p.flowerColor)||typeof p.leafColor!=='string'||!/^#[0-9a-f]{6}$/i.test(p.leafColor))throw new Error('Tipo ou aparência inválida.');
  const params:ShrubParameters={...createShrubRecipe(type).parameters,stage:p.stage,flowerColor:p.flowerColor,leafColor:p.leafColor};
  for(const [key,,min,max] of shrubFields){const n=p[key];if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max||(key==='stemCount'&&!Number.isInteger(n)))throw new Error('Parâmetro de arbusto inválido: '+key);params[key]=n;}
  const styleOptions=parseStyleOptions(value.style,value.styleOptions);
  return {generatorId:'shrub',generatorVersion:1,category:'vegetation',style:value.style,...(styleOptions===undefined?{}:{styleOptions}),seed:value.seed,lod:value.lod,parameters:params};
}
