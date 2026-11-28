import { treeStyles,parseStyleOptions } from './vegetation-style';
import type { TreeStyle,StyleOptions } from './vegetation-style';
export const treeSpecies = ['oak', 'willow', 'maple', 'birch'] as const;
export const treeSeasons = ['spring', 'summer', 'autumn', 'winter'] as const;
export const treeAges = ['young', 'adult', 'old'] as const;
export type TreeSpecies = typeof treeSpecies[number];
export type TreeSeason = typeof treeSeasons[number];
export type TreeAge = typeof treeAges[number];
export type AssetLod = 0 | 1 | 2;
export type VectorTuple = readonly [number, number, number];

export const ornamentalPresets = ['ipe-yellow','ipe-pink','ipe-purple','ipe-white'] as const;
export const bloomStages = ['foliage','buds','bloom','fading','bare'] as const;
export const crownShapes = ['natural','rounded','columnar','open','spreading'] as const;
export type OrnamentalPreset = typeof ornamentalPresets[number];
export type BloomStage = typeof bloomStages[number];
export type CrownShape = typeof crownShapes[number];
export const flowerModels = ['cards','corolla','hybrid','baked'] as const;
export type FlowerModel = typeof flowerModels[number];
export const flowerDefaultsV5 = {
  flowerModel:'hybrid',flowerDiameter:0.12,flowersPerCluster:8,clusterSpread:0.28,
  clusterDepth:0.8,bloomOpening:0.86,tubeRatio:1,petalRuffle:0.10,cardBend:0.16
} as const;
export const woodDefaultsV7={rootFlare:0.65,rootCount:6,woodTwist:0.35,branchVariation:0.65,barkScale:1.4,barkFissures:0.75,lichen:0.15} as const;
export const fusionDefaultsV8={rootLength:3.2,junctionBlend:0.55,woodResolution:88} as const;
export const crownDefaultsV9={crownFill:0.65,crownLobes:5,crownDepth:1,crownGap:0.30} as const;
export const materialDefaultsV10={barkFibers:0.65,barkWeathering:0.45,leafTransmission:0.30,flowerTransmission:0.45} as const;
export interface VegetationOptions {
  rootLength?:number;
  junctionBlend?:number;
  woodResolution?:number;
  crownFill?:number;
  crownLobes?:number;
  crownDepth?:number;
  crownGap?:number;
  barkFibers?:number;
  barkWeathering?:number;
  leafTransmission?:number;
  flowerTransmission?:number;
  rootFlare?:number;
  rootCount?:number;
  woodTwist?:number;
  branchVariation?:number;
  barkScale?:number;
  barkFissures?:number;
  lichen?:number;
  flowerModel?: FlowerModel;
  corollaFraction?: number;
  flowerDiameter?: number;
  flowersPerCluster?: number;
  clusterSpread?: number;
  clusterDepth?: number;
  bloomOpening?: number;
  tubeRatio?: number;
  petalRuffle?: number;
  cardBend?: number;
  ornamental?: OrnamentalPreset;
  bloomStage?: BloomStage;
  crownShape?: CrownShape;
  branchStart?: number;
  branchSpread?: number;
  asymmetry?: number;
  leafDensity?: number;
  leafScale?: number;
  flowerDensity?: number;
  flowerScale?: number;
  barkRelief?: number;
  moss?: number;
}
export const vegetationDefaults = {
  bloomStage:'foliage',crownShape:'natural',branchStart:0.32,branchSpread:1,asymmetry:0.3,
  leafDensity:1,leafScale:1,flowerDensity:0.85,flowerScale:1,barkRelief:0.8,moss:0.15
} as const;
export interface TreeParameters extends VegetationOptions {
  species: TreeSpecies;
  form?: 'tree' | 'shrub';
  season: TreeSeason;
  age: TreeAge;
  height: number;
  trunkRadius: number;
  curvature: number;
  crownWidth: number;
  density: number;
  rootExposure: number;
  health: 'healthy' | 'dry' | 'dead';
}
export interface TreeRecipe {
  generatorId: 'deciduous-tree';
  generatorVersion: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  category: 'vegetation';
  style: TreeStyle;
  styleOptions?:StyleOptions;
  seed: string;
  lod: AssetLod;
  parameters: TreeParameters;
}
export interface AssetConnector {
  id: string;
  type: 'linear' | 'surface' | 'socket' | 'corner' | 'stack' | 'path';
  position: VectorTuple;
  rotation: VectorTuple;
  compatibleTags: readonly string[];
}
export interface AssetMetadata {
  dimensions: VectorTuple;
  pivot: VectorTuple;
  bounds: { min: VectorTuple; max: VectorTuple };
  connectors: readonly AssetConnector[];
  supportSurfaces: readonly { id: string; polygon: readonly VectorTuple[]; normal: VectorTuple }[];
  collisionBounds: readonly { min: VectorTuple; max: VectorTuple }[];
  materialSlots: readonly string[];
  lodLevels: readonly AssetLod[];
  styleTags: readonly string[];
  exportSettings: { unitScale: number };
}
export const treePresets: Readonly<Record<TreeSpecies, TreeParameters>> = {
  oak: {species:'oak',season:'summer',age:'adult',height:5.2,trunkRadius:0.32,curvature:0.26,crownWidth:1.0,density:0.82,rootExposure:0.65,health:'healthy'},
  willow: {species:'willow',season:'summer',age:'adult',height:5.8,trunkRadius:0.29,curvature:0.48,crownWidth:1.23,density:0.78,rootExposure:0.45,health:'healthy'},
  maple: {species:'maple',season:'autumn',age:'adult',height:4.8,trunkRadius:0.24,curvature:0.2,crownWidth:0.95,density:0.88,rootExposure:0.38,health:'healthy'},
  birch: {species:'birch',season:'summer',age:'adult',height:6.1,trunkRadius:0.17,curvature:0.15,crownWidth:0.63,density:0.65,rootExposure:0.25,health:'healthy'}
};
export function createTreeRecipe(species: TreeSpecies = 'oak', seed = 'PC-OAK-001'): TreeRecipe {
  return {generatorId:'deciduous-tree', generatorVersion:10, category:'vegetation', style:'faceted', seed, lod:0, parameters:{...treePresets[species]}};
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isOption<Value extends string>(value: unknown, options: readonly Value[]): value is Value {
  return typeof value === 'string' && options.some(option => option === value);
}
function isBounded(value: unknown, minimum: number, maximum: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= minimum && value <= maximum;
}
export function parseTreeRecipe(value: unknown): TreeRecipe {
  if (!isRecord(value) || value.generatorId !== 'deciduous-tree' || (value.generatorVersion !== 1 && value.generatorVersion !== 2 && value.generatorVersion !== 3 && value.generatorVersion !== 4 && value.generatorVersion !== 5 && value.generatorVersion !== 6 && value.generatorVersion !== 7 && value.generatorVersion !== 8 && value.generatorVersion !== 9 && value.generatorVersion !== 10) ||
      value.category !== 'vegetation' || (!isOption(value.style,treeStyles)||(value.style!=='faceted'&&value.generatorVersion!==10)) ||
      typeof value.seed !== 'string' || !value.seed.trim() || value.seed.length > 128 ||
      (value.lod !== 0 && value.lod !== 1 && value.lod !== 2) || !isRecord(value.parameters)) {
    throw new Error('Receita de árvore inválida ou versão não suportada.');
  }
  const p = value.parameters;
  if(value.style!=='faceted'&&p.form==='shrub')throw new Error('Use o editor independente de arbustos para o estilo cartoon.');
  if (p.form !== undefined && ((value.generatorVersion !== 3 && value.generatorVersion !== 4 && value.generatorVersion !== 5 && value.generatorVersion !== 6 && value.generatorVersion !== 7 && value.generatorVersion !== 8 && value.generatorVersion !== 9 && value.generatorVersion !== 10) || (p.form !== 'tree' && p.form !== 'shrub'))) throw new Error('Forma vegetal incompatível com a receita.');
  const extra:VegetationOptions={};
  const numericOptions = [
    ['branchStart',0.15,0.70],['branchSpread',0.55,1.5],['asymmetry',0,1],
    ['leafDensity',0,1],['leafScale',0.45,1.7],['flowerDensity',0,1],
    ['flowerScale',0.5,1.6],['barkRelief',0,1],['moss',0,1]
  ] as const;
  for(const [key,min,max] of numericOptions){
    if(p[key]!==undefined){
      if(value.generatorVersion<4||!isBounded(p[key],min,max))throw new Error('Parâmetro V4 inválido: '+key);
      extra[key]=p[key];
    }
  }
  const floralOptions = [
    ['flowerDiameter',0.04,0.25],['flowersPerCluster',3,18],['clusterSpread',0.05,0.6],
    ['clusterDepth',0.3,1.5],['bloomOpening',0.15,1.2],['tubeRatio',0.5,1.8],
    ['petalRuffle',0,0.25],['cardBend',0,0.4]
  ] as const;
  for(const [key,min,max] of floralOptions){
    if(p[key]!==undefined){
      if(value.generatorVersion<5||!isBounded(p[key],min,max)||(key==='flowersPerCluster'&&!Number.isInteger(p[key])))throw new Error('Parâmetro floral V5 inválido: '+key);
      extra[key]=p[key];
    }
  }
  if(p.flowerModel!==undefined){
    if(value.generatorVersion<5||!isOption(p.flowerModel,flowerModels)||(p.flowerModel==='baked'&&value.generatorVersion<6))throw new Error('Modelo floral inválido.');
    extra.flowerModel=p.flowerModel;
  }
  if(p.corollaFraction!==undefined){
    if(value.generatorVersion<6||!isBounded(p.corollaFraction,0,1))throw new Error('Fração de corolas V6 inválida.');
    extra.corollaFraction=p.corollaFraction;
  }
  const woodOptions=[['rootFlare',0,1.4],['rootCount',3,9],['woodTwist',0,1],['branchVariation',0,1],['barkScale',0.5,3],['barkFissures',0,1],['lichen',0,1]] as const;
  for(const [key,min,max] of woodOptions){
    if(p[key]!==undefined){
      if(value.generatorVersion<7||!isBounded(p[key],min,max)||(key==='rootCount'&&!Number.isInteger(p[key])))throw new Error('Parâmetro lenhoso V7 inválido: '+key);
      extra[key]=p[key];
    }
  }
  const laterOptions=[
    ['rootLength',8,1,6],['junctionBlend',8,0,1],['woodResolution',8,48,112],
    ['crownFill',9,0,1],['crownLobes',9,2,9],['crownDepth',9,0.55,1.5],['crownGap',9,0,1],
    ['barkFibers',10,0,1],['barkWeathering',10,0,1],['leafTransmission',10,0,1],['flowerTransmission',10,0,1]
  ] as const;
  for(const [key,version,min,max] of laterOptions){
    if(p[key]!==undefined){
      if(value.generatorVersion<version||!isBounded(p[key],min,max)||((key==='woodResolution'||key==='crownLobes')&&!Number.isInteger(p[key])))throw new Error('Parâmetro incompatível: '+key);
      extra[key]=p[key];
    }
  }
  if(p.ornamental!==undefined){
    if(value.generatorVersion<4||!isOption(p.ornamental,ornamentalPresets)||p.form==='shrub'||p.species!=='oak')throw new Error('Ipê exige árvore V4 com perfil base compatível.');
    extra.ornamental=p.ornamental;
  }
  if(p.bloomStage!==undefined){
    if(value.generatorVersion<4||!isOption(p.bloomStage,bloomStages))throw new Error('Estágio de floração inválido.');
    extra.bloomStage=p.bloomStage;
  }
  if(p.crownShape!==undefined){
    if(value.generatorVersion<4||!isOption(p.crownShape,crownShapes))throw new Error('Formato de copa inválido.');
    extra.crownShape=p.crownShape;
  }
  if (!isOption(p.species, treeSpecies) || !isOption(p.season, treeSeasons) || !isOption(p.age, treeAges) ||
      !isOption(p.health, ['healthy','dry','dead'] as const) ||
      !isBounded(p.height, p.form === 'shrub' ? 0.5 : 1.5, 12) || !isBounded(p.trunkRadius, 0.06, 0.9) ||
      p.trunkRadius > p.height * 0.12 || !isBounded(p.curvature, 0, 1) ||
      !isBounded(p.crownWidth, 0.45, 1.5) || !isBounded(p.density, 0.2, 1) ||
      !isBounded(p.rootExposure, 0, 1)) {
    throw new Error('Parâmetros de árvore fora dos limites.');
  }
  const styleOptions=parseStyleOptions(value.style,value.styleOptions);
  return {generatorId:'deciduous-tree', generatorVersion:value.generatorVersion, category:'vegetation', style:value.style,...(styleOptions===undefined?{}:{styleOptions}),
    seed:value.seed, lod:value.lod, parameters:{...extra,...(p.form===undefined?{}:{form:p.form}),species:p.species, season:p.season, age:p.age, health:p.health,
      height:p.height,trunkRadius:p.trunkRadius,curvature:p.curvature,crownWidth:p.crownWidth,density:p.density,rootExposure:p.rootExposure}};
}
