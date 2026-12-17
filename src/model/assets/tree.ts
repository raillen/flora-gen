import {
  isAssetLod,
  isBoundedNumber,
  isHexColor,
  isOption,
  isRecord,
  isValidSeed,
} from './contract';
import type { AssetConnector, AssetLod, AssetMetadata, VectorTuple } from './contract';
import { parseStyleOptions, treeStyles } from './vegetation-style';
import type { StyleOptions, TreeStyle } from './vegetation-style';

export type { AssetConnector, AssetLod, AssetMetadata, VectorTuple };

export const treeSpecies = [
  // Frondosas (11)
  'oak',
  'willow',
  'maple',
  'birch',
  'ginkgo',
  'aspen',
  'japanese-maple',
  'teak',
  'tea-tree',
  'beech',
  'poplar',
  // Coníferas (8)
  'pine',
  'spruce',
  'cypress',
  'araucaria',
  'sequoia',
  'cedar',
  'larch',
  'scots-pine',
  // Palmeiras (5)
  'palm',
  'coconut',
  'date-palm',
  'buriti',
  'carnauba',
  // Especiais, Tropicais & Survival (22)
  'baobab',
  'banyan',
  'eucalyptus',
  'jatoba',
  'bonsai',
  'olive',
  'mangrove',
  'dragon-tree',
  'giant-bamboo',
  'umbrella-acacia',
  'joshua-tree',
  'banksia',
  'marula',
  'kapok',
  'brazil-nut-tree',
  'rubber-tree',
  'brazilwood',
  'pau-ferro',
  'cecropia',
  'dead-snag',
  'charred-ashwood',
  'swamp-hollow',
  // Frutíferas / Pomar (21)
  'apple',
  'orange',
  'lemon',
  'mango',
  'jabuticaba',
  'peach',
  'durian-tree',
  'lychee-tree',
  'breadfruit-tree',
  'fig-tree',
  'pear-tree',
  'plum-tree',
  'walnut-tree',
  'cocoa-tree',
  'cupuacu-tree',
  'acai-tree',
  'pequi-tree',
  'jackfruit-tree',
  'soursop-tree',
  'starfruit-tree',
  'coffee-tree',
] as const;
export const coniferSpecies = [
  'pine',
  'spruce',
  'cypress',
  'araucaria',
  'sequoia',
  'cedar',
  'larch',
  'scots-pine',
] as const;
export const palmSpecies = ['palm', 'coconut', 'date-palm', 'buriti', 'carnauba'] as const;
export const specialTreeSpecies = [
  'baobab',
  'banyan',
  'eucalyptus',
  'jatoba',
  'bonsai',
  'olive',
  'mangrove',
  'dragon-tree',
  'giant-bamboo',
  'umbrella-acacia',
  'joshua-tree',
  'banksia',
  'marula',
  'kapok',
  'brazil-nut-tree',
  'rubber-tree',
  'brazilwood',
  'pau-ferro',
  'cecropia',
  'dead-snag',
  'charred-ashwood',
  'swamp-hollow',
] as const;
export const orchardSpecies = [
  'apple',
  'orange',
  'lemon',
  'mango',
  'jabuticaba',
  'peach',
  'durian-tree',
  'lychee-tree',
  'breadfruit-tree',
  'fig-tree',
  'pear-tree',
  'plum-tree',
  'walnut-tree',
  'cocoa-tree',
  'cupuacu-tree',
  'acai-tree',
  'pequi-tree',
  'jackfruit-tree',
  'soursop-tree',
  'starfruit-tree',
  'coffee-tree',
] as const;
export const treeSeasons = ['spring', 'summer', 'autumn', 'winter'] as const;
export const treeAges = ['young', 'adult', 'old'] as const;
export const treeHealthStates = ['healthy', 'dry', 'dead'] as const;

export type TreeSpecies = typeof treeSpecies[number];
export type ConiferSpecies = typeof coniferSpecies[number];
export type PalmSpecies = typeof palmSpecies[number];
export type SpecialTreeSpecies = typeof specialTreeSpecies[number];
export type OrchardSpecies = typeof orchardSpecies[number];
export type TreeSeason = typeof treeSeasons[number];
export type TreeAge = typeof treeAges[number];
export type TreeHealth = typeof treeHealthStates[number];
export type TreeGeneratorVersion = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export function isConiferSpecies(species: TreeSpecies): species is ConiferSpecies {
  return (coniferSpecies as readonly string[]).includes(species);
}

export function isPalmSpecies(species: TreeSpecies): species is PalmSpecies {
  return (palmSpecies as readonly string[]).includes(species);
}

export function isSpecialTreeSpecies(species: TreeSpecies): species is SpecialTreeSpecies {
  return (specialTreeSpecies as readonly string[]).includes(species);
}

export function isOrchardSpecies(species: TreeSpecies): species is OrchardSpecies {
  return (orchardSpecies as readonly string[]).includes(species);
}

export const ornamentalPresets = [
  'ipe-yellow',
  'ipe-pink',
  'ipe-purple',
  'ipe-white',
  'jacaranda',
  'flamboyant',
  'cherry',
  'quaresmeira',
  'manaca',
  'magnolia',
  'paineira',
  'acacia',
] as const;
export const bloomStages = ['foliage', 'buds', 'bloom', 'fading', 'bare'] as const;
export const crownShapes = ['natural', 'rounded', 'columnar', 'open', 'spreading'] as const;
export const flowerModels = ['cards', 'corolla', 'hybrid', 'baked'] as const;
export const environmentalConditions = [
  'none',
  'snow',
  'moss',
  'storm',
  'lightning',
  'charred',
  'pruned',
  'dead',
] as const;
export const treeBudgetProfiles = ['studio', 'game', 'mobile'] as const;
export const leafShapePresets = [
  'default',
  'ovate',
  'elliptic',
  'lanceolate',
  'cordate',
  'fiddle',
  'spoon',
  'bilobed',
  'mitten',
  'lobed',
] as const;
export const leafMarginPresets = [
  'default',
  'entire',
  'serrate',
  'double',
  'scalloped',
  'spiny',
  'wavy',
] as const;

export type OrnamentalPreset = typeof ornamentalPresets[number];
export type BloomStage = typeof bloomStages[number];
export type CrownShape = typeof crownShapes[number];
export type FlowerModel = typeof flowerModels[number];
export type EnvironmentalCondition = typeof environmentalConditions[number];
export type TreeBudgetProfile = typeof treeBudgetProfiles[number];
export type LeafShapePreset = typeof leafShapePresets[number];
export type LeafMarginPreset = typeof leafMarginPresets[number];

export const vegetationDefaults = {
  bloomStage: 'foliage',
  crownShape: 'natural',
  branchStart: 0.32,
  branchSpread: 1,
  asymmetry: 0.3,
  leafDensity: 1,
  leafScale: 1,
  flowerDensity: 0.85,
  flowerScale: 1,
  barkRelief: 0.8,
  moss: 0.15,
} as const;

export const flowerDefaultsV5 = {
  flowerModel: 'corolla',
  flowerDiameter: 0.12,
  flowersPerCluster: 8,
  clusterSpread: 0.28,
  clusterDepth: 0.8,
  bloomOpening: 0.86,
  tubeRatio: 1,
  petalRuffle: 0.10,
  cardBend: 0.16,
} as const;

export const woodDefaultsV7 = {
  rootFlare: 0.65,
  rootCount: 6,
  woodTwist: 0.35,
  branchVariation: 0.65,
  barkScale: 1.4,
  barkFissures: 0.75,
  lichen: 0.15,
} as const;

export const fusionDefaultsV8 = {
  rootLength: 3.2,
  junctionBlend: 0.55,
  woodResolution: 88,
} as const;

export const crownDefaultsV9 = {
  crownFill: 0.65,
  crownLobes: 5,
  crownDepth: 1,
  crownGap: 0.30,
} as const;

export const materialDefaultsV10 = {
  barkFibers: 0.65,
  barkWeathering: 0.45,
  leafTransmission: 0.30,
  flowerTransmission: 0.45,
} as const;

export interface VegetationOptions {
  rootLength?: number;
  junctionBlend?: number;
  woodResolution?: number;
  crownFill?: number;
  crownLobes?: number;
  crownDepth?: number;
  crownGap?: number;
  barkFibers?: number;
  barkWeathering?: number;
  leafTransmission?: number;
  flowerTransmission?: number;
  rootFlare?: number;
  rootCount?: number;
  woodTwist?: number;
  branchVariation?: number;
  barkScale?: number;
  barkFissures?: number;
  lichen?: number;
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
  leafColor?: string;
  barkColor?: string;
  flowerColor?: string;
  surfaceRoughness?: number;
  condition?: EnvironmentalCondition;
  growthYears?: number;
  budgetProfile?: TreeBudgetProfile;
  leafShape?: LeafShapePreset;
  leafMargin?: LeafMarginPreset;
}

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
  health: TreeHealth;
}

export interface TreeRecipe {
  generatorId: 'deciduous-tree';
  generatorVersion: TreeGeneratorVersion;
  category: 'vegetation';
  style: TreeStyle;
  styleOptions?: StyleOptions;
  seed: string;
  lod: AssetLod;
  parameters: TreeParameters;
}

export const treePresets: Readonly<Record<TreeSpecies, TreeParameters>> = {
  oak: {
    species: 'oak',
    season: 'summer',
    age: 'adult',
    height: 5.2,
    trunkRadius: 0.32,
    curvature: 0.26,
    crownWidth: 1.0,
    density: 0.82,
    rootExposure: 0.65,
    health: 'healthy',
  },
  willow: {
    species: 'willow',
    season: 'summer',
    age: 'adult',
    height: 5.8,
    trunkRadius: 0.29,
    curvature: 0.48,
    crownWidth: 1.23,
    density: 0.78,
    rootExposure: 0.45,
    health: 'healthy',
  },
  maple: {
    species: 'maple',
    season: 'autumn',
    age: 'adult',
    height: 4.8,
    trunkRadius: 0.24,
    curvature: 0.2,
    crownWidth: 0.95,
    density: 0.88,
    rootExposure: 0.38,
    health: 'healthy',
  },
  birch: {
    species: 'birch',
    season: 'summer',
    age: 'adult',
    height: 6.1,
    trunkRadius: 0.17,
    curvature: 0.15,
    crownWidth: 0.63,
    density: 0.65,
    rootExposure: 0.25,
    health: 'healthy',
  },
  pine: {
    species: 'pine',
    season: 'summer',
    age: 'adult',
    height: 7.4,
    trunkRadius: 0.27,
    curvature: 0.12,
    crownWidth: 0.92,
    density: 0.84,
    rootExposure: 0.42,
    health: 'healthy',
  },
  spruce: {
    species: 'spruce',
    season: 'summer',
    age: 'adult',
    height: 8.2,
    trunkRadius: 0.26,
    curvature: 0.05,
    crownWidth: 0.78,
    density: 0.92,
    rootExposure: 0.30,
    health: 'healthy',
  },
  cypress: {
    species: 'cypress',
    season: 'summer',
    age: 'adult',
    height: 7.8,
    trunkRadius: 0.21,
    curvature: 0.04,
    crownWidth: 0.50,
    density: 0.94,
    rootExposure: 0.22,
    health: 'healthy',
  },
  araucaria: {
    species: 'araucaria',
    season: 'summer',
    age: 'adult',
    height: 9.2,
    trunkRadius: 0.30,
    curvature: 0.06,
    crownWidth: 1.06,
    density: 0.84,
    rootExposure: 0.35,
    health: 'healthy',
  },
  palm: {
    species: 'palm',
    season: 'summer',
    age: 'adult',
    height: 8.4,
    trunkRadius: 0.23,
    curvature: 0.18,
    crownWidth: 0.96,
    density: 0.86,
    rootExposure: 0.28,
    health: 'healthy',
  },
  coconut: {
    species: 'coconut',
    season: 'summer',
    age: 'adult',
    height: 7.6,
    trunkRadius: 0.22,
    curvature: 0.68,
    crownWidth: 1.06,
    density: 0.84,
    rootExposure: 0.36,
    health: 'healthy',
  },
  sequoia: {
    species: 'sequoia',
    season: 'summer',
    age: 'old',
    height: 11.8,
    trunkRadius: 0.56,
    curvature: 0.04,
    crownWidth: 0.84,
    density: 0.92,
    rootExposure: 0.64,
    health: 'healthy',
  },
  baobab: {
    species: 'baobab',
    season: 'summer',
    age: 'old',
    height: 9.8,
    trunkRadius: 0.68,
    curvature: 0.06,
    crownWidth: 1.06,
    density: 0.74,
    rootExposure: 0.45,
    health: 'healthy',
  },
  banyan: {
    species: 'banyan',
    season: 'summer',
    age: 'old',
    height: 8.4,
    trunkRadius: 0.50,
    curvature: 0.14,
    crownWidth: 1.46,
    density: 0.92,
    rootExposure: 0.84,
    health: 'healthy',
  },
  eucalyptus: {
    species: 'eucalyptus',
    season: 'summer',
    age: 'adult',
    height: 10.8,
    trunkRadius: 0.28,
    curvature: 0.22,
    crownWidth: 0.84,
    density: 0.76,
    rootExposure: 0.32,
    health: 'healthy',
  },
  jatoba: {
    species: 'jatoba',
    season: 'summer',
    age: 'old',
    height: 8.8,
    trunkRadius: 0.50,
    curvature: 0.12,
    crownWidth: 1.22,
    density: 0.90,
    rootExposure: 0.82,
    health: 'healthy',
  },
  bonsai: {
    species: 'bonsai',
    season: 'summer',
    age: 'old',
    height: 1.8,
    trunkRadius: 0.18,
    curvature: 0.74,
    crownWidth: 1.32,
    density: 0.92,
    rootExposure: 0.78,
    health: 'healthy',
  },
  apple: {
    species: 'apple',
    season: 'summer',
    age: 'adult',
    height: 5.0,
    trunkRadius: 0.24,
    curvature: 0.20,
    crownWidth: 1.12,
    density: 0.88,
    rootExposure: 0.36,
    health: 'healthy',
  },
  orange: {
    species: 'orange',
    season: 'summer',
    age: 'adult',
    height: 4.6,
    trunkRadius: 0.21,
    curvature: 0.14,
    crownWidth: 1.00,
    density: 0.92,
    rootExposure: 0.28,
    health: 'healthy',
  },
  lemon: {
    species: 'lemon',
    season: 'summer',
    age: 'adult',
    height: 4.2,
    trunkRadius: 0.18,
    curvature: 0.18,
    crownWidth: 0.96,
    density: 0.86,
    rootExposure: 0.26,
    health: 'healthy',
  },
  mango: {
    species: 'mango',
    season: 'summer',
    age: 'adult',
    height: 7.2,
    trunkRadius: 0.36,
    curvature: 0.16,
    crownWidth: 1.24,
    density: 0.92,
    rootExposure: 0.48,
    health: 'healthy',
  },
  jabuticaba: {
    species: 'jabuticaba',
    season: 'summer',
    age: 'adult',
    height: 5.4,
    trunkRadius: 0.26,
    curvature: 0.24,
    crownWidth: 1.04,
    density: 0.88,
    rootExposure: 0.38,
    health: 'healthy',
  },
  peach: {
    species: 'peach',
    season: 'summer',
    age: 'adult',
    height: 4.8,
    trunkRadius: 0.22,
    curvature: 0.22,
    crownWidth: 1.08,
    density: 0.84,
    rootExposure: 0.30,
    health: 'healthy',
  },
  ginkgo: {
    species: 'ginkgo',
    season: 'autumn',
    age: 'adult',
    height: 7.4,
    trunkRadius: 0.24,
    curvature: 0.12,
    crownWidth: 0.86,
    density: 0.78,
    rootExposure: 0.34,
    health: 'healthy',
  },
  aspen: {
    species: 'aspen',
    season: 'summer',
    age: 'adult',
    height: 8.6,
    trunkRadius: 0.18,
    curvature: 0.14,
    crownWidth: 0.64,
    density: 0.74,
    rootExposure: 0.18,
    health: 'healthy',
  },
  cedar: {
    species: 'cedar',
    season: 'summer',
    age: 'adult',
    height: 8.4,
    trunkRadius: 0.38,
    curvature: 0.14,
    crownWidth: 1.32,
    density: 0.86,
    rootExposure: 0.44,
    health: 'healthy',
  },
  olive: {
    species: 'olive',
    season: 'summer',
    age: 'old',
    height: 4.8,
    trunkRadius: 0.42,
    curvature: 0.48,
    crownWidth: 1.24,
    density: 0.84,
    rootExposure: 0.64,
    health: 'healthy',
  },
  mangrove: {
    species: 'mangrove',
    season: 'summer',
    age: 'adult',
    height: 5.4,
    trunkRadius: 0.22,
    curvature: 0.28,
    crownWidth: 1.26,
    density: 0.88,
    rootExposure: 0.86,
    health: 'healthy',
  },
  'dragon-tree': {
    species: 'dragon-tree',
    season: 'summer',
    age: 'adult',
    height: 5.6,
    trunkRadius: 0.44,
    curvature: 0.12,
    crownWidth: 1.18,
    density: 0.86,
    rootExposure: 0.34,
    health: 'healthy',
  },
  // v1.6.0 — Frondosas (5)
  'japanese-maple': {
    species: 'japanese-maple',
    season: 'autumn',
    age: 'adult',
    height: 3.8,
    trunkRadius: 0.18,
    curvature: 0.56,
    crownWidth: 1.24,
    density: 0.86,
    rootExposure: 0.42,
    health: 'healthy',
  },
  teak: {
    species: 'teak',
    season: 'summer',
    age: 'adult',
    height: 8.6,
    trunkRadius: 0.34,
    curvature: 0.10,
    crownWidth: 0.94,
    density: 0.86,
    rootExposure: 0.52,
    health: 'healthy',
  },
  'tea-tree': {
    species: 'tea-tree',
    season: 'summer',
    age: 'adult',
    height: 3.4,
    trunkRadius: 0.16,
    curvature: 0.32,
    crownWidth: 1.08,
    density: 0.92,
    rootExposure: 0.30,
    health: 'healthy',
  },
  beech: {
    species: 'beech',
    season: 'summer',
    age: 'old',
    height: 7.4,
    trunkRadius: 0.36,
    curvature: 0.14,
    crownWidth: 1.16,
    density: 0.90,
    rootExposure: 0.48,
    health: 'healthy',
  },
  poplar: {
    species: 'poplar',
    season: 'summer',
    age: 'adult',
    height: 9.2,
    trunkRadius: 0.22,
    curvature: 0.08,
    crownWidth: 0.56,
    density: 0.84,
    rootExposure: 0.28,
    health: 'healthy',
  },
  // v1.6.0 — Coníferas (2)
  larch: {
    species: 'larch',
    season: 'autumn',
    age: 'adult',
    height: 7.8,
    trunkRadius: 0.25,
    curvature: 0.08,
    crownWidth: 0.82,
    density: 0.82,
    rootExposure: 0.38,
    health: 'healthy',
  },
  'scots-pine': {
    species: 'scots-pine',
    season: 'summer',
    age: 'old',
    height: 7.2,
    trunkRadius: 0.28,
    curvature: 0.36,
    crownWidth: 1.04,
    density: 0.84,
    rootExposure: 0.46,
    health: 'healthy',
  },
  // v1.6.0 — Palmeiras (3)
  'date-palm': {
    species: 'date-palm',
    season: 'summer',
    age: 'adult',
    height: 7.8,
    trunkRadius: 0.28,
    curvature: 0.16,
    crownWidth: 1.02,
    density: 0.88,
    rootExposure: 0.34,
    health: 'healthy',
  },
  buriti: {
    species: 'buriti',
    season: 'summer',
    age: 'adult',
    height: 8.8,
    trunkRadius: 0.26,
    curvature: 0.10,
    crownWidth: 0.96,
    density: 0.88,
    rootExposure: 0.32,
    health: 'healthy',
  },
  carnauba: {
    species: 'carnauba',
    season: 'summer',
    age: 'adult',
    height: 7.4,
    trunkRadius: 0.20,
    curvature: 0.12,
    crownWidth: 0.88,
    density: 0.84,
    rootExposure: 0.28,
    health: 'healthy',
  },
  // v1.6.0 — Especiais, Tropicais & Survival (14)
  'giant-bamboo': {
    species: 'giant-bamboo',
    season: 'summer',
    age: 'adult',
    height: 8.4,
    trunkRadius: 0.16,
    curvature: 0.24,
    crownWidth: 0.96,
    density: 0.86,
    rootExposure: 0.25,
    health: 'healthy',
  },
  'umbrella-acacia': {
    species: 'umbrella-acacia',
    season: 'summer',
    age: 'old',
    height: 5.6,
    trunkRadius: 0.28,
    curvature: 0.32,
    crownWidth: 1.44,
    density: 0.82,
    rootExposure: 0.44,
    health: 'healthy',
  },
  'joshua-tree': {
    species: 'joshua-tree',
    season: 'summer',
    age: 'old',
    height: 4.6,
    trunkRadius: 0.28,
    curvature: 0.38,
    crownWidth: 1.04,
    density: 0.78,
    rootExposure: 0.30,
    health: 'healthy',
  },
  banksia: {
    species: 'banksia',
    season: 'summer',
    age: 'adult',
    height: 4.8,
    trunkRadius: 0.26,
    curvature: 0.44,
    crownWidth: 1.06,
    density: 0.84,
    rootExposure: 0.42,
    health: 'healthy',
  },
  marula: {
    species: 'marula',
    season: 'summer',
    age: 'old',
    height: 6.8,
    trunkRadius: 0.44,
    curvature: 0.18,
    crownWidth: 1.24,
    density: 0.82,
    rootExposure: 0.56,
    health: 'healthy',
  },
  kapok: {
    species: 'kapok',
    season: 'summer',
    age: 'old',
    height: 11.4,
    trunkRadius: 0.62,
    curvature: 0.06,
    crownWidth: 1.38,
    density: 0.88,
    rootExposure: 0.94,
    health: 'healthy',
  },
  'brazil-nut-tree': {
    species: 'brazil-nut-tree',
    season: 'summer',
    age: 'old',
    height: 11.0,
    trunkRadius: 0.52,
    curvature: 0.05,
    crownWidth: 1.28,
    density: 0.90,
    rootExposure: 0.72,
    health: 'healthy',
  },
  'rubber-tree': {
    species: 'rubber-tree',
    season: 'summer',
    age: 'adult',
    height: 8.2,
    trunkRadius: 0.32,
    curvature: 0.14,
    crownWidth: 1.02,
    density: 0.86,
    rootExposure: 0.48,
    health: 'healthy',
  },
  brazilwood: {
    species: 'brazilwood',
    season: 'summer',
    age: 'adult',
    height: 7.0,
    trunkRadius: 0.32,
    curvature: 0.24,
    crownWidth: 1.14,
    density: 0.84,
    rootExposure: 0.50,
    health: 'healthy',
  },
  'pau-ferro': {
    species: 'pau-ferro',
    season: 'summer',
    age: 'adult',
    height: 7.6,
    trunkRadius: 0.30,
    curvature: 0.18,
    crownWidth: 1.12,
    density: 0.82,
    rootExposure: 0.44,
    health: 'healthy',
  },
  cecropia: {
    species: 'cecropia',
    season: 'summer',
    age: 'adult',
    height: 6.6,
    trunkRadius: 0.18,
    curvature: 0.12,
    crownWidth: 0.94,
    density: 0.72,
    rootExposure: 0.46,
    health: 'healthy',
  },
  'dead-snag': {
    species: 'dead-snag',
    season: 'winter',
    age: 'old',
    height: 6.2,
    trunkRadius: 0.36,
    curvature: 0.38,
    crownWidth: 0.86,
    density: 0.45,
    rootExposure: 0.68,
    health: 'dead',
  },
  'charred-ashwood': {
    species: 'charred-ashwood',
    season: 'winter',
    age: 'old',
    height: 5.8,
    trunkRadius: 0.34,
    curvature: 0.32,
    crownWidth: 0.82,
    density: 0.42,
    rootExposure: 0.60,
    health: 'dead',
    condition: 'charred',
  },
  'swamp-hollow': {
    species: 'swamp-hollow',
    season: 'summer',
    age: 'old',
    height: 6.4,
    trunkRadius: 0.58,
    curvature: 0.46,
    crownWidth: 1.28,
    density: 0.80,
    rootExposure: 0.92,
    health: 'healthy',
    condition: 'moss',
  },
  // v1.6.0 — Frutíferas / Pomar (15)
  'durian-tree': {
    species: 'durian-tree',
    season: 'summer',
    age: 'adult',
    height: 7.8,
    trunkRadius: 0.34,
    curvature: 0.12,
    crownWidth: 1.10,
    density: 0.88,
    rootExposure: 0.46,
    health: 'healthy',
  },
  'lychee-tree': {
    species: 'lychee-tree',
    season: 'summer',
    age: 'adult',
    height: 5.6,
    trunkRadius: 0.28,
    curvature: 0.22,
    crownWidth: 1.18,
    density: 0.92,
    rootExposure: 0.38,
    health: 'healthy',
  },
  'breadfruit-tree': {
    species: 'breadfruit-tree',
    season: 'summer',
    age: 'adult',
    height: 6.8,
    trunkRadius: 0.32,
    curvature: 0.16,
    crownWidth: 1.16,
    density: 0.90,
    rootExposure: 0.44,
    health: 'healthy',
  },
  'fig-tree': {
    species: 'fig-tree',
    season: 'summer',
    age: 'old',
    height: 5.2,
    trunkRadius: 0.34,
    curvature: 0.44,
    crownWidth: 1.24,
    density: 0.86,
    rootExposure: 0.62,
    health: 'healthy',
  },
  'pear-tree': {
    species: 'pear-tree',
    season: 'summer',
    age: 'adult',
    height: 5.4,
    trunkRadius: 0.22,
    curvature: 0.14,
    crownWidth: 0.82,
    density: 0.86,
    rootExposure: 0.32,
    health: 'healthy',
  },
  'plum-tree': {
    species: 'plum-tree',
    season: 'summer',
    age: 'adult',
    height: 4.6,
    trunkRadius: 0.21,
    curvature: 0.22,
    crownWidth: 1.04,
    density: 0.88,
    rootExposure: 0.30,
    health: 'healthy',
  },
  'walnut-tree': {
    species: 'walnut-tree',
    season: 'summer',
    age: 'old',
    height: 7.0,
    trunkRadius: 0.34,
    curvature: 0.18,
    crownWidth: 1.22,
    density: 0.88,
    rootExposure: 0.50,
    health: 'healthy',
  },
  'cocoa-tree': {
    species: 'cocoa-tree',
    season: 'summer',
    age: 'adult',
    height: 4.4,
    trunkRadius: 0.18,
    curvature: 0.28,
    crownWidth: 1.02,
    density: 0.86,
    rootExposure: 0.34,
    health: 'healthy',
  },
  'cupuacu-tree': {
    species: 'cupuacu-tree',
    season: 'summer',
    age: 'adult',
    height: 5.6,
    trunkRadius: 0.24,
    curvature: 0.22,
    crownWidth: 1.12,
    density: 0.88,
    rootExposure: 0.38,
    health: 'healthy',
  },
  'acai-tree': {
    species: 'acai-tree',
    season: 'summer',
    age: 'adult',
    height: 8.2,
    trunkRadius: 0.16,
    curvature: 0.24,
    crownWidth: 0.90,
    density: 0.86,
    rootExposure: 0.30,
    health: 'healthy',
  },
  'pequi-tree': {
    species: 'pequi-tree',
    season: 'summer',
    age: 'old',
    height: 5.2,
    trunkRadius: 0.34,
    curvature: 0.42,
    crownWidth: 1.22,
    density: 0.84,
    rootExposure: 0.54,
    health: 'healthy',
  },
  'jackfruit-tree': {
    species: 'jackfruit-tree',
    season: 'summer',
    age: 'adult',
    height: 6.8,
    trunkRadius: 0.36,
    curvature: 0.16,
    crownWidth: 1.18,
    density: 0.92,
    rootExposure: 0.52,
    health: 'healthy',
  },
  'soursop-tree': {
    species: 'soursop-tree',
    season: 'summer',
    age: 'adult',
    height: 4.5,
    trunkRadius: 0.19,
    curvature: 0.20,
    crownWidth: 0.98,
    density: 0.88,
    rootExposure: 0.30,
    health: 'healthy',
  },
  'starfruit-tree': {
    species: 'starfruit-tree',
    season: 'summer',
    age: 'adult',
    height: 4.8,
    trunkRadius: 0.20,
    curvature: 0.22,
    crownWidth: 1.04,
    density: 0.86,
    rootExposure: 0.32,
    health: 'healthy',
  },
  'coffee-tree': {
    species: 'coffee-tree',
    season: 'summer',
    age: 'adult',
    height: 3.2,
    trunkRadius: 0.13,
    curvature: 0.16,
    crownWidth: 0.88,
    density: 0.92,
    rootExposure: 0.24,
    health: 'healthy',
  },
};

export function createTreeRecipe(species: TreeSpecies = 'oak', seed = 'PC-OAK-001'): TreeRecipe {
  return {
    generatorId: 'deciduous-tree',
    generatorVersion: 10,
    category: 'vegetation',
    style: 'faceted',
    seed,
    lod: 0,
    parameters: { ...treePresets[species] },
  };
}

const VALID_TREE_VERSIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

type NumericVegetationKey = {
  [Key in keyof VegetationOptions]-?: VegetationOptions[Key] extends number | undefined ? Key : never;
}[keyof VegetationOptions];

interface OptionConstraint {
  key: NumericVegetationKey;
  minimumVersion: TreeGeneratorVersion;
  minimum: number;
  maximum: number;
  integer?: boolean;
  errorPrefix: string;
}

const VEGETATION_OPTION_CONSTRAINTS: readonly OptionConstraint[] = [
  { key: 'branchStart', minimumVersion: 4, minimum: 0.15, maximum: 0.70, errorPrefix: 'Parâmetro V4 inválido' },
  { key: 'branchSpread', minimumVersion: 4, minimum: 0.55, maximum: 1.5, errorPrefix: 'Parâmetro V4 inválido' },
  { key: 'asymmetry', minimumVersion: 4, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro V4 inválido' },
  { key: 'leafDensity', minimumVersion: 4, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro V4 inválido' },
  { key: 'leafScale', minimumVersion: 4, minimum: 0.45, maximum: 1.7, errorPrefix: 'Parâmetro V4 inválido' },
  { key: 'flowerDensity', minimumVersion: 4, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro V4 inválido' },
  { key: 'flowerScale', minimumVersion: 4, minimum: 0.5, maximum: 1.6, errorPrefix: 'Parâmetro V4 inválido' },
  { key: 'barkRelief', minimumVersion: 4, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro V4 inválido' },
  { key: 'moss', minimumVersion: 4, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro V4 inválido' },
  { key: 'flowerDiameter', minimumVersion: 5, minimum: 0.04, maximum: 0.25, errorPrefix: 'Parâmetro floral V5 inválido' },
  { key: 'flowersPerCluster', minimumVersion: 5, minimum: 3, maximum: 18, integer: true, errorPrefix: 'Parâmetro floral V5 inválido' },
  { key: 'clusterSpread', minimumVersion: 5, minimum: 0.05, maximum: 0.6, errorPrefix: 'Parâmetro floral V5 inválido' },
  { key: 'clusterDepth', minimumVersion: 5, minimum: 0.3, maximum: 1.5, errorPrefix: 'Parâmetro floral V5 inválido' },
  { key: 'bloomOpening', minimumVersion: 5, minimum: 0.15, maximum: 1.2, errorPrefix: 'Parâmetro floral V5 inválido' },
  { key: 'tubeRatio', minimumVersion: 5, minimum: 0.5, maximum: 1.8, errorPrefix: 'Parâmetro floral V5 inválido' },
  { key: 'petalRuffle', minimumVersion: 5, minimum: 0, maximum: 0.25, errorPrefix: 'Parâmetro floral V5 inválido' },
  { key: 'cardBend', minimumVersion: 5, minimum: 0, maximum: 0.4, errorPrefix: 'Parâmetro floral V5 inválido' },
  { key: 'corollaFraction', minimumVersion: 6, minimum: 0, maximum: 1, errorPrefix: 'Fração de corolas V6 inválida' },
  { key: 'rootFlare', minimumVersion: 7, minimum: 0, maximum: 1.4, errorPrefix: 'Parâmetro lenhoso V7 inválido' },
  { key: 'rootCount', minimumVersion: 7, minimum: 3, maximum: 9, integer: true, errorPrefix: 'Parâmetro lenhoso V7 inválido' },
  { key: 'woodTwist', minimumVersion: 7, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro lenhoso V7 inválido' },
  { key: 'branchVariation', minimumVersion: 7, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro lenhoso V7 inválido' },
  { key: 'barkScale', minimumVersion: 7, minimum: 0.5, maximum: 3, errorPrefix: 'Parâmetro lenhoso V7 inválido' },
  { key: 'barkFissures', minimumVersion: 7, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro lenhoso V7 inválido' },
  { key: 'lichen', minimumVersion: 7, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro lenhoso V7 inválido' },
  { key: 'rootLength', minimumVersion: 8, minimum: 1, maximum: 6, errorPrefix: 'Parâmetro incompatível' },
  { key: 'junctionBlend', minimumVersion: 8, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro incompatível' },
  { key: 'woodResolution', minimumVersion: 8, minimum: 48, maximum: 112, integer: true, errorPrefix: 'Parâmetro incompatível' },
  { key: 'crownFill', minimumVersion: 9, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro incompatível' },
  { key: 'crownLobes', minimumVersion: 9, minimum: 2, maximum: 9, integer: true, errorPrefix: 'Parâmetro incompatível' },
  { key: 'crownDepth', minimumVersion: 9, minimum: 0.55, maximum: 1.5, errorPrefix: 'Parâmetro incompatível' },
  { key: 'crownGap', minimumVersion: 9, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro incompatível' },
  { key: 'barkFibers', minimumVersion: 10, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro incompatível' },
  { key: 'barkWeathering', minimumVersion: 10, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro incompatível' },
  { key: 'leafTransmission', minimumVersion: 10, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro incompatível' },
  { key: 'flowerTransmission', minimumVersion: 10, minimum: 0, maximum: 1, errorPrefix: 'Parâmetro incompatível' },
  { key: 'surfaceRoughness', minimumVersion: 1, minimum: 0.15, maximum: 1, errorPrefix: 'Parâmetro de superfície inválido' },
  { key: 'growthYears', minimumVersion: 1, minimum: 1, maximum: 120, integer: true, errorPrefix: 'Idade de crescimento inválida' },
];

function isTreeGeneratorVersion(value: unknown): value is TreeGeneratorVersion {
  return typeof value === 'number' && VALID_TREE_VERSIONS.includes(value as TreeGeneratorVersion);
}

function parseVegetationOptions(
  rawParameters: Record<string, unknown>,
  generatorVersion: TreeGeneratorVersion,
): VegetationOptions {
  const options: VegetationOptions = {};
  for (const constraint of VEGETATION_OPTION_CONSTRAINTS) {
    const rawValue = rawParameters[constraint.key];
    if (rawValue === undefined) continue;
    const isValidRange = isBoundedNumber(rawValue, constraint.minimum, constraint.maximum);
    const isValidInteger = !constraint.integer || Number.isInteger(rawValue);
    if (generatorVersion < constraint.minimumVersion || !isValidRange || !isValidInteger) {
      throw new Error(`${constraint.errorPrefix}: ${constraint.key}`);
    }
    options[constraint.key] = rawValue;
  }

  if (rawParameters.flowerModel !== undefined) {
    const model = rawParameters.flowerModel;
    if (generatorVersion < 5 || !isOption(model, flowerModels) || (model === 'baked' && generatorVersion < 6)) {
      throw new Error('Modelo floral inválido.');
    }
    options.flowerModel = model;
  }

  if (rawParameters.ornamental !== undefined) {
    const ornamental = rawParameters.ornamental;
    if (
      generatorVersion < 4
      || !isOption(ornamental, ornamentalPresets)
      || rawParameters.form === 'shrub'
      || rawParameters.species !== 'oak'
    ) {
      throw new Error('Ipê exige árvore V4 com perfil base compatível.');
    }
    options.ornamental = ornamental;
  }

  if (rawParameters.bloomStage !== undefined) {
    if (generatorVersion < 4 || !isOption(rawParameters.bloomStage, bloomStages)) {
      throw new Error('Estágio de floração inválido.');
    }
    options.bloomStage = rawParameters.bloomStage;
  }

  if (rawParameters.crownShape !== undefined) {
    if (generatorVersion < 4 || !isOption(rawParameters.crownShape, crownShapes)) {
      throw new Error('Formato de copa inválido.');
    }
    options.crownShape = rawParameters.crownShape;
  }

  for (const colorKey of ['leafColor', 'barkColor', 'flowerColor'] as const) {
    const rawColor = rawParameters[colorKey];
    if (rawColor === undefined) continue;
    if (!isHexColor(rawColor)) {
      throw new Error(`Cor personalizada inválida: ${colorKey}`);
    }
    options[colorKey] = rawColor;
  }

  if (rawParameters.condition !== undefined) {
    if (!isOption(rawParameters.condition, environmentalConditions)) {
      throw new Error('Condição ambiental inválida.');
    }
    options.condition = rawParameters.condition;
  }

  if (rawParameters.budgetProfile !== undefined) {
    if (!isOption(rawParameters.budgetProfile, treeBudgetProfiles)) {
      throw new Error('Perfil de orçamento de malha inválido.');
    }
    options.budgetProfile = rawParameters.budgetProfile;
  }

  if (rawParameters.leafShape !== undefined) {
    if (!isOption(rawParameters.leafShape, leafShapePresets)) {
      throw new Error('Formato de folha inválido.');
    }
    options.leafShape = rawParameters.leafShape;
  }

  if (rawParameters.leafMargin !== undefined) {
    if (!isOption(rawParameters.leafMargin, leafMarginPresets)) {
      throw new Error('Margem de folha inválida.');
    }
    options.leafMargin = rawParameters.leafMargin;
  }

  return options;
}

function parseCoreTreeParameters(rawParameters: Record<string, unknown>): Omit<TreeParameters, keyof VegetationOptions> {
  if (
    !isOption(rawParameters.species, treeSpecies)
    || !isOption(rawParameters.season, treeSeasons)
    || !isOption(rawParameters.age, treeAges)
    || !isOption(rawParameters.health, treeHealthStates)
    || !isBoundedNumber(rawParameters.height, rawParameters.form === 'shrub' ? 0.5 : 1.5, 12)
    || !isBoundedNumber(rawParameters.trunkRadius, 0.06, 0.9)
    || rawParameters.trunkRadius > rawParameters.height * 0.12
    || !isBoundedNumber(rawParameters.curvature, 0, 1)
    || !isBoundedNumber(rawParameters.crownWidth, 0.45, 1.5)
    || !isBoundedNumber(rawParameters.density, 0.2, 1)
    || !isBoundedNumber(rawParameters.rootExposure, 0, 1)
  ) {
    throw new Error('Parâmetros de árvore fora dos limites.');
  }

  const form = rawParameters.form === 'tree' || rawParameters.form === 'shrub' ? rawParameters.form : undefined;
  return {
    ...(form === undefined ? {} : { form }),
    species: rawParameters.species,
    season: rawParameters.season,
    age: rawParameters.age,
    health: rawParameters.health,
    height: rawParameters.height,
    trunkRadius: rawParameters.trunkRadius,
    curvature: rawParameters.curvature,
    crownWidth: rawParameters.crownWidth,
    density: rawParameters.density,
    rootExposure: rawParameters.rootExposure,
  };
}

export function parseTreeRecipe(value: unknown): TreeRecipe {
  if (
    !isRecord(value)
    || value.generatorId !== 'deciduous-tree'
    || !isTreeGeneratorVersion(value.generatorVersion)
    || value.category !== 'vegetation'
    || !isOption(value.style, treeStyles)
    || (value.style !== 'faceted' && value.generatorVersion !== 10)
    || !isValidSeed(value.seed)
    || !isAssetLod(value.lod)
    || !isRecord(value.parameters)
  ) {
    throw new Error('Receita de árvore inválida ou versão não suportada.');
  }

  const rawParameters = value.parameters;
  if (value.style !== 'faceted' && rawParameters.form === 'shrub') {
    throw new Error('Use o editor independente de arbustos para o estilo cartoon.');
  }
  if (
    rawParameters.form !== undefined
    && (value.generatorVersion < 3 || (rawParameters.form !== 'tree' && rawParameters.form !== 'shrub'))
  ) {
    throw new Error('Forma vegetal incompatível com a receita.');
  }

  const extraOptions = parseVegetationOptions(rawParameters, value.generatorVersion);
  const coreParameters = parseCoreTreeParameters(rawParameters);
  const styleOptions = parseStyleOptions(value.style, value.styleOptions);

  return {
    generatorId: 'deciduous-tree',
    generatorVersion: value.generatorVersion,
    category: 'vegetation',
    style: value.style,
    ...(styleOptions === undefined ? {} : { styleOptions }),
    seed: value.seed,
    lod: value.lod,
    parameters: { ...extraOptions, ...coreParameters },
  };
}
