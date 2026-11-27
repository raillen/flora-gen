export const treeSpecies = ['oak', 'willow', 'maple', 'birch'] as const;
export const treeSeasons = ['spring', 'summer', 'autumn', 'winter'] as const;
export const treeAges = ['young', 'adult', 'old'] as const;
export type TreeSpecies = typeof treeSpecies[number];
export type TreeSeason = typeof treeSeasons[number];
export type TreeAge = typeof treeAges[number];
export type AssetLod = 0 | 1 | 2;
export type VectorTuple = readonly [number, number, number];

export interface TreeParameters {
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
  generatorVersion: 1 | 2 | 3;
  category: 'vegetation';
  style: 'faceted';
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
  return {generatorId:'deciduous-tree', generatorVersion:3, category:'vegetation', style:'faceted', seed, lod:0, parameters:{...treePresets[species]}};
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
  if (!isRecord(value) || value.generatorId !== 'deciduous-tree' || (value.generatorVersion !== 1 && value.generatorVersion !== 2 && value.generatorVersion !== 3) ||
      value.category !== 'vegetation' || value.style !== 'faceted' ||
      typeof value.seed !== 'string' || !value.seed.trim() || value.seed.length > 128 ||
      (value.lod !== 0 && value.lod !== 1 && value.lod !== 2) || !isRecord(value.parameters)) {
    throw new Error('Receita de árvore inválida ou versão não suportada.');
  }
  const p = value.parameters;
  if (p.form !== undefined && (value.generatorVersion !== 3 || (p.form !== 'tree' && p.form !== 'shrub'))) throw new Error('Forma vegetal incompatível com a receita.');
  if (!isOption(p.species, treeSpecies) || !isOption(p.season, treeSeasons) || !isOption(p.age, treeAges) ||
      !isOption(p.health, ['healthy','dry','dead'] as const) ||
      !isBounded(p.height, p.form === 'shrub' ? 0.35 : 1.5, 12) || !isBounded(p.trunkRadius, 0.06, 0.9) ||
      p.trunkRadius > p.height * 0.12 || !isBounded(p.curvature, 0, 1) ||
      !isBounded(p.crownWidth, 0.45, 1.5) || !isBounded(p.density, 0.2, 1) ||
      !isBounded(p.rootExposure, 0, 1)) {
    throw new Error('Parâmetros de árvore fora dos limites.');
  }
  return {generatorId:'deciduous-tree', generatorVersion:value.generatorVersion, category:'vegetation', style:'faceted',
    seed:value.seed, lod:value.lod, parameters:{...(p.form===undefined?{}:{form:p.form}),species:p.species, season:p.season, age:p.age, health:p.health,
      height:p.height,trunkRadius:p.trunkRadius,curvature:p.curvature,crownWidth:p.crownWidth,density:p.density,rootExposure:p.rootExposure}};
}
