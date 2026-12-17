import * as Three from 'three';
import { generateCapsuleCollidersFromGraph } from '../../core/botany/colliders';
import {
  ENVIRONMENTAL_CONDITION_CATALOG,
  TREE_BUDGET_PROFILE_SPECS,
  resolveEffectiveTreeRecipe,
  simulateTreeGrowth,
} from '../../core/botany/growth-simulation';
import { downloadBlob, downloadFile } from '../../export/download';
import { createNaturePropAsset } from '../../generators/props/nature-prop-mesh';
import { generateDeciduousTree } from '../../generators/vegetation/deciduous-tree';
import type { VegetationTextureFactory, VegetationTextureKind } from '../../generators/vegetation/deciduous-tree';
import { adaptTreeRecipeToPlantGraph } from '../../generators/vegetation/plant-graph-adapters';
import { buildRiggedTreeWithWindAnimation, buildTreeRigPreviewData } from '../../generators/vegetation/tree-rig';
import { createParameterLockStore, createRecipeHistory } from '../../model/assets/history';
import {
  BOTANICAL_PALETTES,
  applyPaletteToTreeRecipe,
  findBotanicalPalette,
  isAppearanceOnlyTreeChange,
} from '../../model/assets/palette-library';
import { formatMigrationStatus, migrateAndParseTreeRecipe } from '../../model/assets/recipe-schema';
import {
  CURATED_TREE_RECIPES,
  TREE_COMPARE_AB_MODES,
  buildCompareAbPlan,
  deriveCompareSeed,
  findCuratedTreeRecipe,
  type TreeCompareAbMode,
  type TreeCompareAbPlan,
} from '../../model/assets/tree-showcase';
import {
  NATURE_PROP_CATEGORY_META,
  NATURE_PROP_PRESETS,
  createNaturePropRecipe,
} from '../../model/assets/nature-prop';
import type { FruitVariant } from '../../model/assets/nature-prop';
import {
  bloomStages,
  crownDefaultsV9,
  crownShapes,
  createTreeRecipe,
  flowerDefaultsV5,
  flowerModels,
  fusionDefaultsV8,
  materialDefaultsV10,
  ornamentalPresets,
  parseTreeRecipe,
  treeAges,
  treeHealthStates,
  treePresets,
  treeSeasons,
  vegetationDefaults,
  woodDefaultsV7,
} from '../../model/assets/tree';
import type {
  BloomStage,
  CrownShape,
  EnvironmentalCondition,
  FlowerModel,
  LeafMarginPreset,
  LeafShapePreset,
  OrchardSpecies,
  OrnamentalPreset,
  TreeAge,
  TreeBudgetProfile,
  TreeGeneratorVersion,
  TreeHealth,
  TreeParameters,
  TreeRecipe,
  TreeSeason,
  TreeSpecies,
} from '../../model/assets/tree';
import { supportsTreeStyle } from '../../model/assets/compatibility';
import { styleNames, treeStyles } from '../../model/assets/vegetation-style';
import type { TreeStyle } from '../../model/assets/vegetation-style';
import { createNaturePropTextureBundle } from '../../rendering/props/prop-pbr';
import { createTreePbrBundle } from '../../rendering/vegetation/botanical-textures-v4';
import type { TreePbrBundle } from '../../rendering/vegetation/botanical-textures-v4';
import {
  buildMaterialsZipBundle,
  createPbrTexturePack,
  MATERIAL_SLOT_META,
  MaterialOverrideManager,
  pixelChannelToCanvas,
} from '../../rendering/vegetation/material-overrides';
import type { MaterialSlotId, ProceduralSlotPack, StudioMaterialSnapshot } from '../../rendering/vegetation/material-overrides';
import { createTreeViewport } from '../../rendering/vegetation/tree-viewport';
import { createArchiveModal } from './archive-modal';
import {
  attachParameterLocks,
  bindNatureCameraTools,
  bindNatureWorkspace,
  bindRecipeImport,
  createNatureCategoryMarkup,
  createNatureHeaderMarkup,
  createNatureInspectorBackdropMarkup,
  createNatureInspectorCloseMarkup,
  createNatureInspectorOpenMarkup,
  createShaderPopoverMarkup,
  formatMeshEstimateKb,
  generateNatureSeed,
  registerGlobalStageProfiler,
  requireControl,
  setNatureStatus,
  syncShaderPopoverSelection,
} from './lab-shared';
import type { ShaderOptionItem } from './lab-shared';
import { createMaterialStudioModal } from './material-studio';
import { bindNatureExports } from './nature-exports';
import { organizeNatureInspector } from './nature-inspector';
import {
  ORCHARD_TREE_CARDS,
  createOrchardCardArtSvg,
  isOrchardQuerySpecies,
} from './orchard-catalog';
import { bindPresetThumbnails } from './preset-thumbnails';
import { bindLiveVegetation, bindNumericSliders, bindStyleControls } from './vegetation-style-controls';

type TreeAsset = ReturnType<typeof generateDeciduousTree>;

const TREE_SHADER_ITEMS: readonly ShaderOptionItem[] = [
  { value: 'faceted', label: 'PBR Estúdio', description: 'Casca PBR, folhas botânicas com normais e translucidez' },
  { value: 'cartoon', label: 'Cartoon Cozy', description: 'Volumes lobados suaves e estética estilizada' },
];

type TreeCatalogFamily = 'all' | 'deciduous' | 'ornamental' | 'conifer' | 'palm' | 'special';
type TreeSectionFamily = Exclude<TreeCatalogFamily, 'all'>;

interface ModelCardEntry {
  readonly id: string;
  readonly name: string;
  readonly family: TreeSectionFamily;
}

const TREE_FAMILY_SECTIONS: readonly { id: TreeSectionFamily; label: string; filterLabel: string }[] = [
  { id: 'deciduous', label: 'Frondosas', filterLabel: 'Frondosas' },
  { id: 'ornamental', label: 'Ornamentais Floridas', filterLabel: 'Floridas' },
  { id: 'conifer', label: 'Coníferas', filterLabel: 'Coníferas' },
  { id: 'palm', label: 'Palmeiras', filterLabel: 'Palmeiras' },
  { id: 'special', label: 'Especiais e Monumentais', filterLabel: 'Especiais' },
];

const MODEL_CARDS: readonly ModelCardEntry[] = [
  { id: 'oak', name: 'Carvalho', family: 'deciduous' },
  { id: 'willow', name: 'Salgueiro', family: 'deciduous' },
  { id: 'maple', name: 'Bordo', family: 'deciduous' },
  { id: 'birch', name: 'Bétula', family: 'deciduous' },
  { id: 'ginkgo', name: 'Ginkgo', family: 'deciduous' },
  { id: 'aspen', name: 'Álamo', family: 'deciduous' },
  { id: 'japanese-maple', name: 'Bordo Japonês', family: 'deciduous' },
  { id: 'teak', name: 'Teca', family: 'deciduous' },
  { id: 'tea-tree', name: 'Árvore-do-Chá', family: 'deciduous' },
  { id: 'beech', name: 'Faia Europeia', family: 'deciduous' },
  { id: 'poplar', name: 'Choupo', family: 'deciduous' },
  { id: 'ipe-yellow', name: 'Ipê', family: 'ornamental' },
  { id: 'jacaranda', name: 'Jacarandá', family: 'ornamental' },
  { id: 'flamboyant', name: 'Flamboyant', family: 'ornamental' },
  { id: 'cherry', name: 'Cerejeira', family: 'ornamental' },
  { id: 'quaresmeira', name: 'Quaresmeira', family: 'ornamental' },
  { id: 'manaca', name: 'Manacá', family: 'ornamental' },
  { id: 'magnolia', name: 'Magnólia', family: 'ornamental' },
  { id: 'paineira', name: 'Paineira', family: 'ornamental' },
  { id: 'acacia', name: 'Acácia', family: 'ornamental' },
  { id: 'pine', name: 'Pinheiro', family: 'conifer' },
  { id: 'spruce', name: 'Abeto', family: 'conifer' },
  { id: 'cypress', name: 'Cipreste', family: 'conifer' },
  { id: 'araucaria', name: 'Araucária', family: 'conifer' },
  { id: 'sequoia', name: 'Sequoia', family: 'conifer' },
  { id: 'cedar', name: 'Cedro-do-Líbano', family: 'conifer' },
  { id: 'larch', name: 'Lariço', family: 'conifer' },
  { id: 'scots-pine', name: 'Pinheiro-Silvestre', family: 'conifer' },
  { id: 'palm', name: 'Palmeira', family: 'palm' },
  { id: 'coconut', name: 'Coqueiro', family: 'palm' },
  { id: 'date-palm', name: 'Tamareira', family: 'palm' },
  { id: 'buriti', name: 'Buriti', family: 'palm' },
  { id: 'carnauba', name: 'Carnaúba', family: 'palm' },
  { id: 'baobab', name: 'Baobá', family: 'special' },
  { id: 'banyan', name: 'Figueira', family: 'special' },
  { id: 'eucalyptus', name: 'Eucalipto', family: 'special' },
  { id: 'jatoba', name: 'Jatobá', family: 'special' },
  { id: 'bonsai', name: 'Bonsai', family: 'special' },
  { id: 'olive', name: 'Oliveira', family: 'special' },
  { id: 'mangrove', name: 'Mangue-vermelho', family: 'special' },
  { id: 'dragon-tree', name: 'Árvore-do-Dragão', family: 'special' },
  { id: 'giant-bamboo', name: 'Bambu-Gigante', family: 'special' },
  { id: 'umbrella-acacia', name: 'Acácia-de-Savana', family: 'special' },
  { id: 'joshua-tree', name: 'Árvore-de-Josué', family: 'special' },
  { id: 'banksia', name: 'Banksia', family: 'special' },
  { id: 'marula', name: 'Marula', family: 'special' },
  { id: 'kapok', name: 'Sumaúma', family: 'special' },
  { id: 'brazil-nut-tree', name: 'Castanheira', family: 'special' },
  { id: 'rubber-tree', name: 'Seringueira', family: 'special' },
  { id: 'brazilwood', name: 'Pau-Brasil', family: 'special' },
  { id: 'pau-ferro', name: 'Pau-Ferro', family: 'special' },
  { id: 'cecropia', name: 'Embaúba', family: 'special' },
  { id: 'dead-snag', name: 'Árvore Morta (Snag)', family: 'special' },
  { id: 'charred-ashwood', name: 'Árvore Carbonizada', family: 'special' },
  { id: 'swamp-hollow', name: 'Árvore Oca do Pântano', family: 'special' },
];

const CATALOG_FILTERS: readonly { id: TreeCatalogFamily; label: string }[] = [
  { id: 'all', label: `Todas (${MODEL_CARDS.length})` },
  ...TREE_FAMILY_SECTIONS.map(section => ({
    id: section.id,
    label: `${section.filterLabel} (${MODEL_CARDS.filter(card => card.family === section.id).length})`,
  })),
];

function fruitPropCardPlaceholderSvg(variant: FruitVariant): string {
  const preset = NATURE_PROP_PRESETS[variant];
  const p = preset.parameters.primaryColor;
  const s = preset.parameters.secondaryColor;
  const a = preset.parameters.accentColor;
  return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
    <rect width="120" height="72" rx="8" fill="#eef3f8"/>
    <ellipse cx="60" cy="58" rx="34" ry="7" fill="rgba(22,34,48,0.12)"/>
    <rect x="38" y="24" width="44" height="32" rx="10" fill="${p}"/>
    <circle cx="48" cy="34" r="10" fill="${s}" opacity="0.65"/>
    <circle cx="72" cy="30" r="9" fill="${a}" opacity="0.88"/>
  </svg>`;
}

const LEAF_SWATCHES = ['#3b6b28', '#528534', '#6fa03b', '#96a83a', '#c96f24', '#b8351e'] as const;
const BARK_SWATCHES = ['#544030', '#44362c', '#6b5c4d', '#7c654d', '#d8d0c1', '#38302b'] as const;
const FLOWER_SWATCH_OPTIONS: readonly (readonly [hex: string, label: string])[] = [
  ['#f5c400', 'Amarelo (Ipê / Acácia)'],
  ['#f03e8e', 'Rosa vibrante'],
  ['#9c42d8', 'Roxo real'],
  ['#f8f5ec', 'Branco creme'],
  ['#7f6df0', 'Lilás Jacarandá'],
  ['#e83b24', 'Vermelho Flamboyant'],
  ['#ff8a65', 'Coral / Pêssego'],
  ['#4c82e6', 'Azul celeste'],
];

const ORNAMENTAL_DEFAULT_FLOWER_HEX: Record<OrnamentalPreset, string> = {
  'ipe-yellow': '#f5c400',
  'ipe-pink': '#f03e8e',
  'ipe-purple': '#9c42d8',
  'ipe-white': '#f8f5ec',
  jacaranda: '#7f6df0',
  flamboyant: '#e83b24',
  cherry: '#ffb4cc',
  quaresmeira: '#8a32cc',
  manaca: '#8d4ce0',
  magnolia: '#f8f5ec',
  paineira: '#f25892',
  acacia: '#f5c400',
};

function resolveCatalogModelId(recipe: TreeRecipe): string {
  const ornamental = recipe.parameters.ornamental;
  if (ornamental === 'ipe-pink' || ornamental === 'ipe-purple' || ornamental === 'ipe-white') {
    return 'ipe-yellow';
  }
  return ornamental ?? recipe.parameters.species;
}

const ORNAMENTAL_PRESET_TUNING: Record<
  OrnamentalPreset,
  {
    height: number;
    trunkRadius: number;
    curvature: number;
    crownShape: CrownShape;
    crownWidth: number;
    density: number;
    branchStart: number;
    branchSpread: number;
    rootExposure: number;
    rootFlare?: number;
    leafDensity: number;
    flowerDensity: number;
    flowerScale: number;
    flowerDiameter: number;
    flowersPerCluster: number;
    clusterSpread: number;
    tubeRatio?: number;
    bloomOpening?: number;
    crownFill: number;
    crownLobes: number;
    crownDepth: number;
    crownGap: number;
  }
> = {
  'ipe-yellow': {
    height: 6.8, trunkRadius: 0.28, curvature: 0.14, crownShape: 'rounded', crownWidth: 1.2,
    density: 0.96, branchStart: 0.45, branchSpread: 1.18, rootExposure: 0.36,
    leafDensity: 0, flowerDensity: 1, flowerScale: 1.38, flowerDiameter: 0.15,
    flowersPerCluster: 14, clusterSpread: 0.4, crownFill: 0.96, crownLobes: 6, crownDepth: 1.16, crownGap: 0.08,
  },
  'ipe-pink': {
    height: 6.8, trunkRadius: 0.28, curvature: 0.14, crownShape: 'rounded', crownWidth: 1.2,
    density: 0.96, branchStart: 0.45, branchSpread: 1.18, rootExposure: 0.36,
    leafDensity: 0, flowerDensity: 1, flowerScale: 1.38, flowerDiameter: 0.15,
    flowersPerCluster: 14, clusterSpread: 0.4, crownFill: 0.96, crownLobes: 6, crownDepth: 1.16, crownGap: 0.08,
  },
  'ipe-purple': {
    height: 6.8, trunkRadius: 0.28, curvature: 0.14, crownShape: 'rounded', crownWidth: 1.2,
    density: 0.96, branchStart: 0.45, branchSpread: 1.18, rootExposure: 0.36,
    leafDensity: 0, flowerDensity: 1, flowerScale: 1.38, flowerDiameter: 0.15,
    flowersPerCluster: 14, clusterSpread: 0.4, crownFill: 0.96, crownLobes: 6, crownDepth: 1.16, crownGap: 0.08,
  },
  'ipe-white': {
    height: 6.6, trunkRadius: 0.27, curvature: 0.16, crownShape: 'rounded', crownWidth: 1.18,
    density: 0.96, branchStart: 0.44, branchSpread: 1.16, rootExposure: 0.36,
    leafDensity: 0, flowerDensity: 1, flowerScale: 1.36, flowerDiameter: 0.15,
    flowersPerCluster: 14, clusterSpread: 0.4, crownFill: 0.95, crownLobes: 6, crownDepth: 1.15, crownGap: 0.08,
  },
  jacaranda: {
    height: 7.2, trunkRadius: 0.28, curvature: 0.18, crownShape: 'spreading', crownWidth: 1.24,
    density: 0.94, branchStart: 0.42, branchSpread: 1.24, rootExposure: 0.42,
    leafDensity: 0.38, flowerDensity: 1, flowerScale: 1.28, flowerDiameter: 0.13,
    flowersPerCluster: 14, clusterSpread: 0.42, tubeRatio: 1.32, crownFill: 0.92, crownLobes: 6, crownDepth: 1.12, crownGap: 0.1,
  },
  flamboyant: {
    height: 6.8, trunkRadius: 0.34, curvature: 0.14, crownShape: 'spreading', crownWidth: 1.32,
    density: 0.95, branchStart: 0.48, branchSpread: 1.28, rootExposure: 0.74, rootFlare: 0.95,
    leafDensity: 0.48, flowerDensity: 1, flowerScale: 1.26, flowerDiameter: 0.16,
    flowersPerCluster: 11, clusterSpread: 0.40, crownFill: 0.94, crownLobes: 7, crownDepth: 0.88, crownGap: 0.09,
  },
  cherry: {
    height: 5.6, trunkRadius: 0.24, curvature: 0.22, crownShape: 'rounded', crownWidth: 1.16,
    density: 0.96, branchStart: 0.40, branchSpread: 1.16, rootExposure: 0.4,
    leafDensity: 0.12, flowerDensity: 1, flowerScale: 1.24, flowerDiameter: 0.12,
    flowersPerCluster: 14, clusterSpread: 0.36, tubeRatio: 0.58, bloomOpening: 1.12,
    crownFill: 0.95, crownLobes: 6, crownDepth: 1.06, crownGap: 0.09,
  },
  quaresmeira: {
    height: 5.6, trunkRadius: 0.23, curvature: 0.16, crownShape: 'rounded', crownWidth: 1.06,
    density: 0.94, branchStart: 0.34, branchSpread: 1.1, rootExposure: 0.35,
    leafDensity: 0.9, flowerDensity: 0.96, flowerScale: 1.24, flowerDiameter: 0.15,
    flowersPerCluster: 11, clusterSpread: 0.36, crownFill: 0.92, crownLobes: 5, crownDepth: 1.12, crownGap: 0.1,
  },
  manaca: {
    height: 5.0, trunkRadius: 0.21, curvature: 0.16, crownShape: 'rounded', crownWidth: 1.02,
    density: 0.95, branchStart: 0.36, branchSpread: 1.08, rootExposure: 0.34,
    leafDensity: 0.82, flowerDensity: 1, flowerScale: 1.22, flowerDiameter: 0.14,
    flowersPerCluster: 13, clusterSpread: 0.35, crownFill: 0.94, crownLobes: 5, crownDepth: 1.1, crownGap: 0.09,
  },
  magnolia: {
    height: 5.8, trunkRadius: 0.24, curvature: 0.15, crownShape: 'open', crownWidth: 1.08,
    density: 0.9, branchStart: 0.36, branchSpread: 1.12, rootExposure: 0.38,
    leafDensity: 0.34, flowerDensity: 0.92, flowerScale: 1.32, flowerDiameter: 0.21,
    flowersPerCluster: 7, clusterSpread: 0.34, tubeRatio: 1.15, bloomOpening: 0.72,
    crownFill: 0.88, crownLobes: 5, crownDepth: 1.12, crownGap: 0.14,
  },
  paineira: {
    height: 8.0, trunkRadius: 0.46, curvature: 0.08, crownShape: 'spreading', crownWidth: 1.2,
    density: 0.94, branchStart: 0.56, branchSpread: 1.22, rootExposure: 0.72, rootFlare: 0.92,
    leafDensity: 0.36, flowerDensity: 0.96, flowerScale: 1.24, flowerDiameter: 0.18,
    flowersPerCluster: 10, clusterSpread: 0.38, crownFill: 0.92, crownLobes: 6, crownDepth: 1.0, crownGap: 0.1,
  },
  acacia: {
    height: 6.2, trunkRadius: 0.25, curvature: 0.18, crownShape: 'spreading', crownWidth: 1.32,
    density: 0.94, branchStart: 0.38, branchSpread: 1.24, rootExposure: 0.45,
    leafDensity: 0.58, flowerDensity: 1, flowerScale: 1.30, flowerDiameter: 0.12,
    flowersPerCluster: 15, clusterSpread: 0.38, crownFill: 0.92, crownLobes: 6, crownDepth: 0.96, crownGap: 0.1,
  },
};

function createOrnamentalPresetParameters(ornamental: OrnamentalPreset, generatorVersion: TreeGeneratorVersion): TreeParameters {
  const tuning = ORNAMENTAL_PRESET_TUNING[ornamental];
  return {
    ...treePresets.oak,
    ornamental,
    bloomStage: 'bloom',
    crownShape: tuning.crownShape,
    height: tuning.height,
    trunkRadius: tuning.trunkRadius,
    curvature: tuning.curvature,
    crownWidth: tuning.crownWidth,
    density: tuning.density,
    branchStart: tuning.branchStart,
    branchSpread: tuning.branchSpread,
    rootExposure: tuning.rootExposure,
    flowerDensity: tuning.flowerDensity,
    flowerScale: tuning.flowerScale,
    leafDensity: tuning.leafDensity,
    ...(generatorVersion >= 5
      ? {
          flowerModel: 'corolla' as const,
          flowerDiameter: tuning.flowerDiameter,
          flowersPerCluster: tuning.flowersPerCluster,
          clusterSpread: tuning.clusterSpread,
          ...(tuning.tubeRatio !== undefined ? { tubeRatio: tuning.tubeRatio } : {}),
          ...(tuning.bloomOpening !== undefined ? { bloomOpening: tuning.bloomOpening } : {}),
        }
      : {}),
    ...(generatorVersion >= 7 && tuning.rootFlare !== undefined ? { rootFlare: tuning.rootFlare } : {}),
    ...(generatorVersion >= 9
      ? {
          crownFill: tuning.crownFill,
          crownLobes: tuning.crownLobes,
          crownDepth: tuning.crownDepth,
          crownGap: tuning.crownGap,
        }
      : {}),
  };
}

const SPECIES_V4_TUNING: Partial<
  Record<
    TreeSpecies,
    {
      branchStart?: number;
      branchSpread?: number;
      crownShape?: CrownShape;
      rootFlare?: number;
      woodTwist?: number;
      leafDensity?: number;
      leafScale?: number;
    }
  >
> = {
  ginkgo: { branchStart: 0.34, branchSpread: 0.94, crownShape: 'natural', leafDensity: 0.88 },
  aspen: { branchStart: 0.46, branchSpread: 0.82, crownShape: 'columnar', leafDensity: 0.82 },
  'japanese-maple': { branchStart: 0.24, branchSpread: 1.24, crownShape: 'spreading', rootFlare: 0.56, woodTwist: 0.42, leafDensity: 0.92 },
  teak: { branchStart: 0.48, branchSpread: 0.94, crownShape: 'rounded', rootFlare: 0.62, leafDensity: 0.90 },
  'tea-tree': { branchStart: 0.26, branchSpread: 1.12, crownShape: 'spreading', leafDensity: 0.96 },
  beech: { branchStart: 0.36, branchSpread: 1.14, crownShape: 'rounded', rootFlare: 0.58, leafDensity: 0.94 },
  poplar: { branchStart: 0.28, branchSpread: 0.68, crownShape: 'columnar', leafDensity: 0.90 },
  sequoia: { branchStart: 0.42, branchSpread: 0.96, crownShape: 'natural', rootFlare: 0.55 },
  cedar: { branchStart: 0.40, branchSpread: 1.08, crownShape: 'spreading', rootFlare: 0.64, leafDensity: 0.94 },
  larch: { branchStart: 0.36, branchSpread: 0.94, crownShape: 'natural', rootFlare: 0.42, leafDensity: 0.84 },
  'scots-pine': { branchStart: 0.54, branchSpread: 1.12, crownShape: 'spreading', rootFlare: 0.50, woodTwist: 0.35, leafDensity: 0.86 },
  baobab: { branchStart: 0.66, branchSpread: 1.06, crownShape: 'spreading', rootFlare: 0.28, leafDensity: 0.76 },
  banyan: { branchStart: 0.46, branchSpread: 1.32, crownShape: 'spreading', rootFlare: 0.78, leafDensity: 0.94 },
  eucalyptus: { branchStart: 0.48, branchSpread: 0.86, crownShape: 'columnar', leafDensity: 0.82 },
  jatoba: { branchStart: 0.44, branchSpread: 1.16, crownShape: 'rounded', rootFlare: 0.92, leafDensity: 0.96 },
  bonsai: { branchStart: 0.40, branchSpread: 1.08, crownShape: 'natural', rootFlare: 0.32, leafDensity: 1.0 },
  olive: { branchStart: 0.30, branchSpread: 1.16, crownShape: 'spreading', rootFlare: 0.92, woodTwist: 0.90, leafDensity: 0.92 },
  mangrove: { branchStart: 0.42, branchSpread: 1.18, crownShape: 'spreading', rootFlare: 0.45, leafDensity: 0.94 },
  'dragon-tree': { branchStart: 0.44, branchSpread: 1.12, crownShape: 'spreading', rootFlare: 0.42, leafDensity: 0.98 },
  'giant-bamboo': { branchStart: 0.44, branchSpread: 0.92, crownShape: 'columnar', leafDensity: 0.90 },
  'umbrella-acacia': { branchStart: 0.54, branchSpread: 1.38, crownShape: 'spreading', rootFlare: 0.52, leafDensity: 0.84 },
  'joshua-tree': { branchStart: 0.42, branchSpread: 1.10, crownShape: 'natural', leafDensity: 0.94 },
  banksia: { branchStart: 0.30, branchSpread: 1.14, crownShape: 'natural', woodTwist: 0.58, leafDensity: 0.88 },
  marula: { branchStart: 0.44, branchSpread: 1.24, crownShape: 'spreading', rootFlare: 0.62, leafDensity: 0.86 },
  kapok: { branchStart: 0.58, branchSpread: 1.32, crownShape: 'spreading', rootFlare: 1.0, leafDensity: 0.90 },
  'brazil-nut-tree': { branchStart: 0.56, branchSpread: 1.24, crownShape: 'rounded', rootFlare: 0.82, leafDensity: 0.94 },
  'rubber-tree': { branchStart: 0.46, branchSpread: 1.04, crownShape: 'rounded', rootFlare: 0.56, leafDensity: 0.88 },
  brazilwood: { branchStart: 0.36, branchSpread: 1.16, crownShape: 'spreading', woodTwist: 0.36, leafDensity: 0.88 },
  'pau-ferro': { branchStart: 0.38, branchSpread: 1.12, crownShape: 'rounded', rootFlare: 0.50, leafDensity: 0.86 },
  cecropia: { branchStart: 0.58, branchSpread: 1.06, crownShape: 'open', rootFlare: 0.54, leafDensity: 0.78 },
  'dead-snag': { branchStart: 0.38, branchSpread: 0.96, crownShape: 'natural', rootFlare: 0.84, woodTwist: 0.48, leafDensity: 0 },
  'charred-ashwood': { branchStart: 0.40, branchSpread: 0.92, crownShape: 'natural', rootFlare: 0.72, woodTwist: 0.40, leafDensity: 0 },
  'swamp-hollow': { branchStart: 0.42, branchSpread: 1.28, crownShape: 'spreading', rootFlare: 1.0, woodTwist: 0.66, leafDensity: 0.82 },
  apple: { branchStart: 0.32, branchSpread: 1.06, crownShape: 'rounded', leafDensity: 0.92 },
  orange: { branchStart: 0.32, branchSpread: 1.0, crownShape: 'rounded', leafDensity: 0.95 },
  lemon: { branchStart: 0.30, branchSpread: 1.02, crownShape: 'rounded', leafDensity: 0.92 },
  mango: { branchStart: 0.36, branchSpread: 1.14, crownShape: 'rounded', leafDensity: 0.98 },
  jabuticaba: { branchStart: 0.34, branchSpread: 1.0, crownShape: 'rounded', leafDensity: 0.92 },
  peach: { branchStart: 0.30, branchSpread: 1.08, crownShape: 'open', leafDensity: 0.88 },
  'durian-tree': { branchStart: 0.42, branchSpread: 1.08, crownShape: 'rounded', rootFlare: 0.56, leafDensity: 0.90 },
  'lychee-tree': { branchStart: 0.34, branchSpread: 1.18, crownShape: 'rounded', leafDensity: 0.94 },
  'breadfruit-tree': { branchStart: 0.40, branchSpread: 1.16, crownShape: 'rounded', rootFlare: 0.52, leafDensity: 0.92 },
  'fig-tree': { branchStart: 0.28, branchSpread: 1.24, crownShape: 'spreading', rootFlare: 0.72, woodTwist: 0.52, leafDensity: 0.90 },
  'pear-tree': { branchStart: 0.34, branchSpread: 0.88, crownShape: 'columnar', leafDensity: 0.90 },
  'plum-tree': { branchStart: 0.32, branchSpread: 1.04, crownShape: 'rounded', leafDensity: 0.90 },
  'walnut-tree': { branchStart: 0.38, branchSpread: 1.22, crownShape: 'spreading', rootFlare: 0.60, leafDensity: 0.92 },
  'cocoa-tree': { branchStart: 0.36, branchSpread: 1.04, crownShape: 'rounded', leafDensity: 0.90 },
  'cupuacu-tree': { branchStart: 0.38, branchSpread: 1.12, crownShape: 'rounded', leafDensity: 0.92 },
  'acai-tree': { branchStart: 0.64, branchSpread: 0.96, crownShape: 'natural', leafDensity: 0.88 },
  'pequi-tree': { branchStart: 0.32, branchSpread: 1.22, crownShape: 'spreading', woodTwist: 0.64, leafDensity: 0.88 },
  'jackfruit-tree': { branchStart: 0.38, branchSpread: 1.18, crownShape: 'rounded', rootFlare: 0.60, leafDensity: 0.94 },
  'soursop-tree': { branchStart: 0.32, branchSpread: 1.00, crownShape: 'rounded', leafDensity: 0.92 },
  'starfruit-tree': { branchStart: 0.32, branchSpread: 1.04, crownShape: 'rounded', leafDensity: 0.90 },
  'coffee-tree': { branchStart: 0.24, branchSpread: 0.94, crownShape: 'natural', leafDensity: 0.94 },
};

function createSpeciesPresetParameters(species: TreeSpecies, generatorVersion: TreeGeneratorVersion): TreeParameters {
  const base = { ...treePresets[species] };
  const tuning = SPECIES_V4_TUNING[species];
  if (!tuning || generatorVersion < 4) return base;
  return {
    ...base,
    ...(tuning.branchStart !== undefined ? { branchStart: tuning.branchStart } : {}),
    ...(tuning.branchSpread !== undefined ? { branchSpread: tuning.branchSpread } : {}),
    ...(tuning.crownShape !== undefined ? { crownShape: tuning.crownShape } : {}),
    ...(tuning.leafDensity !== undefined ? { leafDensity: tuning.leafDensity } : {}),
    ...(tuning.leafScale !== undefined ? { leafScale: tuning.leafScale } : {}),
    ...(generatorVersion >= 7 && tuning.rootFlare !== undefined ? { rootFlare: tuning.rootFlare } : {}),
    ...(generatorVersion >= 7 && tuning.woodTwist !== undefined ? { woodTwist: tuning.woodTwist } : {}),
  };
}

function modelArtSvg(id: string): string {
  if (id === 'spruce' || id === 'larch') {
    const c1 = id === 'larch' ? '#d89a28' : '#2d5a3c';
    const c2 = id === 'larch' ? '#c27b1e' : '#244b32';
    const c3 = id === 'larch' ? '#a66216' : '#1e3f2a';
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M57 64 L59 50 L61 50 L63 64 Z" fill="#594333"/>
      <polygon points="60,8 42,30 78,30" fill="${c1}"/>
      <polygon points="60,18 37,43 83,43" fill="${c2}"/>
      <polygon points="60,30 33,56 87,56" fill="${c3}"/>
    </svg>`;
  }
  if (id === 'sequoia') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M53 64 L56 34 L64 34 L67 64 Z" fill="#8b3f24"/>
      <polygon points="60,6 44,24 76,24" fill="#2d5e32"/>
      <polygon points="60,14 40,34 80,34" fill="#255029"/>
      <polygon points="60,24 37,44 83,44" fill="#1e4423"/>
    </svg>`;
  }
  if (id === 'pine' || id === 'scots-pine') {
    const trunkD = id === 'scots-pine'
      ? 'M55 64 C52 50 66 40 58 26 L62 26 C70 40 57 50 61 64 Z'
      : 'M56 64 L58 34 L62 34 L64 64 Z';
    const trunkFill = id === 'scots-pine' ? '#b8683c' : '#774b36';
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="${trunkD}" fill="${trunkFill}"/>
      <ellipse cx="47" cy="34" rx="16" ry="8" fill="#2e5638"/>
      <ellipse cx="73" cy="30" rx="15" ry="8" fill="#366642"/>
      <ellipse cx="60" cy="20" rx="20" ry="10" fill="#3f7349"/>
    </svg>`;
  }
  if (id === 'cypress' || id === 'poplar') {
    const c1 = id === 'poplar' ? '#4d8236' : '#2a5235';
    const c2 = id === 'poplar' ? '#6ca644' : '#3a6b44';
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <rect x="58" y="54" width="4" height="10" fill="${id === 'poplar' ? '#a69e8c' : '#5e4b3c'}"/>
      <path d="M60 6 C50 22 49 46 54 58 L66 58 C71 46 70 22 60 6 Z" fill="${c1}"/>
      <path d="M60 10 C55 24 55 44 58 56 L63 56 C66 44 65 24 60 10 Z" fill="${c2}"/>
    </svg>`;
  }
  if (id === 'araucaria') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M57 64 L58.5 22 L61.5 22 L63 64 Z" fill="#635143"/>
      <path d="M60 32 Q44 33 38 24 M60 32 Q76 33 82 24 M60 22 Q48 22 44 15 M60 22 Q72 22 76 15" stroke="#5c493b" stroke-width="2.2" fill="none"/>
      <ellipse cx="38" cy="23" rx="11" ry="4.5" fill="#2b5532"/>
      <ellipse cx="82" cy="23" rx="11" ry="4.5" fill="#2b5532"/>
      <ellipse cx="46" cy="15" rx="10" ry="4" fill="#396c40"/>
      <ellipse cx="74" cy="15" rx="10" ry="4" fill="#396c40"/>
      <ellipse cx="60" cy="12" rx="12" ry="4.5" fill="#427a48"/>
    </svg>`;
  }
  if (id === 'palm' || id === 'coconut' || id === 'date-palm' || id === 'buriti' || id === 'carnauba') {
    const curve = id === 'coconut'
      ? 'M55 64 Q53 42 63 22 L66 23 Q58 43 60 64 Z'
      : 'M57 64 Q58 42 59 22 L62 22 Q62 42 63 64 Z';
    const cx = id === 'coconut' ? 64 : 60;
    const isFan = id === 'buriti' || id === 'carnauba';
    const trunkColor = id === 'carnauba' ? '#6d5e4d' : id === 'date-palm' ? '#6e523a' : '#7c6652';
    const frondColor = id === 'carnauba' ? '#4f8858' : id === 'buriti' ? '#3f7d32' : '#3c7a30';
    const crown = isFan
      ? `<circle cx="${cx - 14}" cy="22" r="9" fill="${frondColor}"/><circle cx="${cx + 14}" cy="22" r="9" fill="${frondColor}"/><circle cx="${cx}" cy="15" r="11" fill="#4f923e"/><path d="M${cx} 22 L${cx - 20} 18 M${cx} 22 L${cx + 20} 18 M${cx} 22 L${cx} 8" stroke="#6aa652" stroke-width="2"/>`
      : `<path d="M${cx} 22 Q${cx - 18} 12 ${cx - 28} 28 M${cx} 22 Q${cx + 18} 12 ${cx + 28} 28 M${cx} 22 Q${cx - 14} 6 ${cx - 20} 16 M${cx} 22 Q${cx + 14} 6 ${cx + 20} 16 M${cx} 22 Q${cx} 6 ${cx - 6} 8" stroke="${frondColor}" stroke-width="4" stroke-linecap="round" fill="none"/>`;
    const fruits = id === 'coconut'
      ? `<circle cx="${cx - 3}" cy="26" r="2.6" fill="#6f4f28"/><circle cx="${cx + 2}" cy="27" r="2.6" fill="#5e4320"/>`
      : id === 'date-palm'
        ? `<ellipse cx="${cx - 4}" cy="26" rx="2" ry="3.5" fill="#c97e24"/><ellipse cx="${cx + 4}" cy="26" rx="2" ry="3.5" fill="#b46a1c"/>`
        : id === 'buriti'
          ? `<circle cx="${cx - 3}" cy="26" r="2.2" fill="#9c3c1e"/><circle cx="${cx + 3}" cy="26" r="2.2" fill="#9c3c1e"/>`
          : `<rect x="${cx - 2.2}" y="21" width="4.4" height="7" rx="2" fill="#4f8334"/>`;
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="${curve}" fill="${trunkColor}"/>
      ${crown}
      ${fruits}
    </svg>`;
  }
  if (id === 'giant-bamboo') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M49 64 L51 14 M58 64 L59 10 M68 64 L66 16 M75 64 L72 22" stroke="#689642" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M49 50 L53 50 M50 36 L54 36 M58 46 L61 46 M58 32 L61 32 M66 44 L69 44" stroke="#45662a" stroke-width="1.4"/>
      <ellipse cx="45" cy="24" rx="10" ry="6" fill="#488430"/>
      <ellipse cx="74" cy="25" rx="11" ry="6" fill="#488430"/>
      <ellipse cx="60" cy="14" rx="14" ry="7" fill="#5da03c"/>
    </svg>`;
  }
  if (id === 'umbrella-acacia') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M56 64 L58 34 L62 34 L64 64 Z" fill="#6b5642"/>
      <path d="M60 36 L34 24 M60 35 L86 24 M60 34 L60 21" stroke="#6b5642" stroke-width="2.4" stroke-linecap="round"/>
      <ellipse cx="60" cy="21" rx="34" ry="6.5" fill="#4c6e2c"/>
      <ellipse cx="60" cy="18" rx="28" ry="5" fill="#648c38"/>
    </svg>`;
  }
  if (id === 'joshua-tree') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M56 64 L57 38 L63 38 L64 64 Z" fill="#8b765c"/>
      <path d="M59 42 Q43 40 42 26 M61 40 Q76 38 77 24 M60 38 L60 18" stroke="#8b765c" stroke-width="3.6" stroke-linecap="round" fill="none"/>
      <circle cx="42" cy="24" r="6.5" fill="#5d7c3e"/>
      <circle cx="77" cy="22" r="6.5" fill="#5d7c3e"/>
      <circle cx="60" cy="16" r="7.5" fill="#6f924a"/>
    </svg>`;
  }
  if (id === 'banksia') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M54 64 C52 50 64 46 57 35 L63 35 C67 45 63 54 66 64 Z" fill="#685e54"/>
      <ellipse cx="46" cy="30" rx="14" ry="10" fill="#3a663e"/>
      <ellipse cx="73" cy="28" rx="14" ry="10" fill="#467a48"/>
      <ellipse cx="60" cy="21" rx="15" ry="9" fill="#528b52"/>
      <rect x="44" y="18" width="4" height="8" rx="2" fill="#e6b822"/>
      <rect x="68" y="16" width="4" height="8" rx="2" fill="#e6b822"/>
      <rect x="57" y="11" width="4" height="8" rx="2" fill="#f0c832"/>
    </svg>`;
  }
  if (id === 'dead-snag' || id === 'charred-ashwood') {
    const woodColor = id === 'charred-ashwood' ? '#252120' : '#a89f91';
    const bgFill = id === 'charred-ashwood' ? '#e7eaee' : '#eef3f8';
    const ember = id === 'charred-ashwood'
      ? `<circle cx="58" cy="54" r="1.8" fill="#ff5a1f"/><circle cx="62" cy="46" r="1.5" fill="#ff7324"/>`
      : '';
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="${bgFill}"/>
      <path d="M52 64 L57 32 L63 32 L68 64 Z" fill="${woodColor}"/>
      <path d="M59 35 L40 20 M48 27 L45 14 M61 34 L80 18 M70 26 L75 12 M60 32 L58 14" stroke="${woodColor}" stroke-width="2.6" stroke-linecap="round" fill="none"/>
      ${ember}
    </svg>`;
  }
  if (id === 'swamp-hollow') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#e6eeec"/>
      <path d="M44 64 C47 48 51 36 55 32 L65 32 C69 36 73 48 76 64 Z" fill="#524b3e"/>
      <ellipse cx="60" cy="52" rx="4.5" ry="7" fill="#1e1a16"/>
      <ellipse cx="45" cy="27" rx="15" ry="10" fill="#3b5e36"/>
      <ellipse cx="75" cy="27" rx="15" ry="10" fill="#3b5e36"/>
      <ellipse cx="60" cy="20" rx="19" ry="11" fill="#4f7a44"/>
      <path d="M36 33 L36 44 M46 35 L46 47 M74 35 L74 47 M84 33 L84 44" stroke="#7c9668" stroke-width="1.6" stroke-linecap="round"/>
    </svg>`;
  }
  if (id === 'baobab' || id === 'marula') {
    const trunkW = id === 'baobab'
      ? 'M48 64 C44 48 46 34 52 26 L68 26 C74 34 76 48 72 64 Z'
      : 'M51 64 C49 48 52 36 55 28 L65 28 C68 36 71 48 69 64 Z';
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="${trunkW}" fill="#928474"/>
      <path d="M54 27 L42 18 M66 27 L78 18 M60 26 L60 15" stroke="#857768" stroke-width="3.2" stroke-linecap="round"/>
      <ellipse cx="42" cy="17" rx="11" ry="6" fill="#4f7c34"/>
      <ellipse cx="78" cy="17" rx="11" ry="6" fill="#4f7c34"/>
      <ellipse cx="60" cy="13" rx="14" ry="6.5" fill="#689844"/>
    </svg>`;
  }
  if (id === 'banyan') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M55 64 L57 36 L63 36 L65 64 Z" fill="#776a5c"/>
      <path d="M41 38 L39 64 M48 40 L47 64 M72 40 L73 64 M80 38 L82 64" stroke="#7c7062" stroke-width="2.2" stroke-linecap="round"/>
      <ellipse cx="42" cy="30" rx="18" ry="12" fill="#2e5e2e"/>
      <ellipse cx="78" cy="30" rx="18" ry="12" fill="#2e5e2e"/>
      <ellipse cx="60" cy="22" rx="22" ry="13" fill="#447c3c"/>
    </svg>`;
  }
  if (id === 'bonsai') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M40 53 L80 53 L76 63 L44 63 Z" fill="#2e5266"/>
      <rect x="38" y="51" width="44" height="3.5" rx="1.5" fill="#436e85"/>
      <path d="M58 51 C50 42 68 35 60 22" stroke="#6c523c" stroke-width="4.5" stroke-linecap="round" fill="none"/>
      <ellipse cx="45" cy="36" rx="13" ry="5.5" fill="#326634"/>
      <ellipse cx="74" cy="31" rx="12" ry="5" fill="#3b753b"/>
      <ellipse cx="60" cy="20" rx="16" ry="6.5" fill="#478743"/>
    </svg>`;
  }
  if (id === 'cedar') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M56 64 L58 20 L62 20 L64 64 Z" fill="#684a38"/>
      <rect x="26" y="40" width="68" height="7" rx="3.5" fill="#235449"/>
      <rect x="30" y="29" width="60" height="7" rx="3.5" fill="#2c6658"/>
      <rect x="35" y="18" width="50" height="7" rx="3.5" fill="#357968"/>
      <rect x="42" y="10" width="36" height="6" rx="3" fill="#428e7b"/>
    </svg>`;
  }
  if (id === 'mangrove') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M57 44 L59 32 L61 32 L63 44 Z" fill="#706256"/>
      <path d="M58 40 Q42 46 36 64 M59 42 Q49 49 46 64 M62 42 Q71 49 74 64 M62 40 Q78 46 84 64 M60 44 L60 64" stroke="#74665a" stroke-width="2.4" stroke-linecap="round" fill="none"/>
      <ellipse cx="44" cy="27" rx="16" ry="10" fill="#235c34"/>
      <ellipse cx="76" cy="27" rx="16" ry="10" fill="#235c34"/>
      <ellipse cx="60" cy="20" rx="22" ry="12" fill="#327a46"/>
    </svg>`;
  }
  if (id === 'dragon-tree') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M53 64 L55 38 L65 38 L67 64 Z" fill="#b4afa2"/>
      <path d="M56 40 L42 26 M64 40 L78 26 M60 39 L52 24 M60 39 L68 24" stroke="#a6a194" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M32 28 Q60 6 88 28 Z" fill="#376e5c"/>
      <path d="M38 25 Q60 10 82 25 Z" fill="#4c8c76"/>
    </svg>`;
  }
  if (id === 'olive') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M52 64 C50 52 62 46 57 36 L63 36 C68 46 64 54 67 64 Z" fill="#8b877d"/>
      <ellipse cx="44" cy="30" rx="16" ry="10" fill="#6b805c"/>
      <ellipse cx="76" cy="30" rx="16" ry="10" fill="#788e68"/>
      <ellipse cx="60" cy="22" rx="20" ry="11" fill="#8ea37e"/>
    </svg>`;
  }
  if (id === 'eucalyptus') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M57 64 L58.5 26 L61.5 26 L63 64 Z" fill="#c7c3ae"/>
      <ellipse cx="50" cy="28" rx="10" ry="13" fill="#45786c"/>
      <ellipse cx="70" cy="26" rx="10" ry="12" fill="#4f8779"/>
      <ellipse cx="60" cy="18" rx="12" ry="12" fill="#639e8e"/>
    </svg>`;
  }
  const fruitDots: Record<string, { color: string; onTrunk?: boolean }> = {
    apple: { color: '#d4242c' },
    orange: { color: '#f58216' },
    lemon: { color: '#f2d922' },
    mango: { color: '#eb9a24' },
    jabuticaba: { color: '#38154d', onTrunk: true },
    peach: { color: '#f27858' },
  };
  const canopies: Record<string, [string, string, string?]> = {
    oak: ['#3d702c', '#5b923e'],
    willow: ['#4f7c3c', '#74a052'],
    maple: ['#b84c24', '#e0892c'],
    birch: ['#588c3a', '#87b852'],
    ginkgo: ['#d69f14', '#f7cf2c'],
    aspen: ['#70a634', '#a4ce48'],
    'japanese-maple': ['#8b1414', '#d62828'],
    teak: ['#39692b', '#568d3e'],
    'tea-tree': ['#2d6b38', '#48914e'],
    beech: ['#4a782c', '#6da040'],
    jatoba: ['#2c5c28', '#467f3a'],
    kapok: ['#285626', '#44823b'],
    'brazil-nut-tree': ['#295a2a', '#427f3e'],
    'rubber-tree': ['#326430', '#4f8c44'],
    brazilwood: ['#3d722c', '#5c9440', '#d8a620'],
    'pau-ferro': ['#386b32', '#58904a'],
    cecropia: ['#4c7d48', '#83a87a'],
    apple: ['#3a6e2b', '#56903d'],
    orange: ['#2b6124', '#428034'],
    lemon: ['#326b26', '#4d8c38'],
    mango: ['#2b5e27', '#447d38'],
    jabuticaba: ['#356b2a', '#528a3e'],
    peach: ['#3e722e', '#5d9442'],
    'ipe-yellow': ['#d99b18', '#f5ce38'],
    'ipe-pink': ['#c92472', '#ff5ea8'],
    'ipe-purple': ['#7c46a8', '#b57ae0'],
    'ipe-white': ['#d8d0bc', '#f8f5ec'],
    jacaranda: ['#5b52b8', '#988ef0'],
    flamboyant: ['#c72d18', '#ff5c2b'],
    cherry: ['#e68eb0', '#ffd0e2'],
    quaresmeira: ['#5a2499', '#9448e0'],
    manaca: ['#6a30ad', '#f7f4fb', '#eb6eb8'],
    magnolia: ['#e5d6dc', '#fff6f9'],
    paineira: ['#c94c8a', '#f79ac6'],
    acacia: ['#d6a61a', '#ffe052'],
  };
  const [deep, light, accent] = canopies[id] ?? ['#3d702c', '#5b923e'];
  const trunk =
    id === 'birch'
      ? '#dcd5c6'
      : id === 'aspen'
        ? '#e8e6dc'
        : id === 'cecropia' || id === 'beech'
          ? '#a8a498'
          : id === 'pau-ferro'
            ? '#8b867a'
            : id === 'rubber-tree'
              ? '#9a9080'
              : id === 'paineira'
                ? '#6c7262'
                : id === 'jabuticaba'
                  ? '#b08468'
                  : '#5e4736';
  const trunkPath =
    id === 'paineira'
      ? 'M55 64 C52 54 53 45 57 38 L63 38 C67 45 68 54 65 64 Z'
      : id === 'jatoba' || id === 'kapok' || id === 'brazil-nut-tree'
        ? 'M52 64 L56 38 L64 38 L68 64 Z'
        : 'M56 64 L58 40 L62 40 L64 64 Z';
  const fruitMeta = fruitDots[id];
  const fruitsMarkup = fruitMeta
    ? fruitMeta.onTrunk
      ? `<circle cx="57" cy="48" r="2.2" fill="${fruitMeta.color}"/><circle cx="63" cy="52" r="2.2" fill="${fruitMeta.color}"/><circle cx="58" cy="57" r="2.1" fill="${fruitMeta.color}"/><circle cx="62" cy="44" r="2.0" fill="${fruitMeta.color}"/>`
      : `<circle cx="46" cy="34" r="2.8" fill="${fruitMeta.color}"/><circle cx="61" cy="24" r="2.8" fill="${fruitMeta.color}"/><circle cx="72" cy="33" r="2.8" fill="${fruitMeta.color}"/><circle cx="54" cy="36" r="2.5" fill="${fruitMeta.color}"/><circle cx="67" cy="22" r="2.4" fill="${fruitMeta.color}"/>`
    : '';
  return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
    <rect width="120" height="72" rx="8" fill="#eef3f8"/>
    <path d="${trunkPath}" fill="${trunk}"/>
    <circle cx="46" cy="34" r="14" fill="${deep}"/>
    <circle cx="74" cy="34" r="13" fill="${accent ?? deep}"/>
    <circle cx="60" cy="24" r="16" fill="${light}"/>
    ${fruitsMarkup}
  </svg>`;
}

function getTreeStyleDisplayLabel(style: TreeStyle): string {
  return style === 'faceted' ? 'PBR Estúdio' : styleNames[style];
}

function getTreeModelTitle(recipe: TreeRecipe): string {
  const key = resolveCatalogModelId(recipe);
  const entry = MODEL_CARDS.find(card => card.id === key);
  if (entry) return entry.name;
  const orchardEntry = ORCHARD_TREE_CARDS.find(card => card.id === key);
  return orchardEntry ? orchardEntry.name : 'Carvalho';
}

function createNumberField(
  id: string,
  label: string,
  min: number,
  max: number,
  step: number,
  value: number,
  lockKey: string,
): string {
  return `<label class="param-row">
    <span class="param-label">${label}</span>
    <input id="${id}" data-lock-key="${lockKey}" type="number" min="${min}" max="${max}" step="${step}" value="${value}">
  </label>`;
}

function createTreeLabMarkup(orchardMode: boolean): string {
  const fruitVariants = NATURE_PROP_CATEGORY_META.fruits.variants as readonly FruitVariant[];
  const totalFruitsCount = ORCHARD_TREE_CARDS.length + fruitVariants.length;

  const filterButtons = orchardMode
    ? [
        { id: 'all', label: `Todas (${totalFruitsCount})` },
        { id: 'orchard', label: `Árvores de Pomar (${ORCHARD_TREE_CARDS.length})` },
        { id: 'fruit-plants', label: `Plantas e Trepadeiras (${fruitVariants.length})` },
      ]
        .map(
          (filter, index) =>
            `<button type="button" class="catalog-filter-btn${index === 0 ? ' is-active' : ''}" data-catalog-filter="${filter.id}" aria-pressed="${index === 0 ? 'true' : 'false'}">${filter.label}</button>`,
        )
        .join('')
    : CATALOG_FILTERS.map(
        (filter, index) =>
          `<button type="button" class="catalog-filter-btn${index === 0 ? ' is-active' : ''}" data-catalog-filter="${filter.id}" aria-pressed="${index === 0 ? 'true' : 'false'}">${filter.label}</button>`,
      ).join('');

  const catalogSections = orchardMode
    ? `<section class="catalog-section" data-section-family="orchard">
        <div class="catalog-section-head">
          <span>Árvores de Pomar</span>
          <span class="catalog-section-count">${ORCHARD_TREE_CARDS.length}</span>
        </div>
        <div class="nature-catalog">
          ${ORCHARD_TREE_CARDS.map(
            card =>
              `<button type="button" class="nature-preset-card" data-model="${card.id}" data-family="orchard" title="${card.subtitle}">${createOrchardCardArtSvg(card)}<span>${card.name}</span></button>`,
          ).join('')}
        </div>
      </section>
      <section class="catalog-section" data-section-family="fruit-plants">
        <div class="catalog-section-head">
          <span>Plantas, Trepadeiras e Exóticas</span>
          <span class="catalog-section-count">${fruitVariants.length}</span>
        </div>
        <div class="nature-catalog">
          ${fruitVariants
            .map(variant => {
              const preset = NATURE_PROP_PRESETS[variant];
              return `<button type="button" class="nature-preset-card" data-fruit-prop="${variant}" data-family="fruit-plants" title="${preset.subtitle}">${fruitPropCardPlaceholderSvg(variant)}<span>${preset.label}</span></button>`;
            })
            .join('')}
        </div>
      </section>`
    : TREE_FAMILY_SECTIONS.map(section => {
        const cards = MODEL_CARDS.filter(card => card.family === section.id);
        return `<section class="catalog-section" data-section-family="${section.id}">
          <div class="catalog-section-head">
            <span>${section.label}</span>
            <span class="catalog-section-count">${cards.length}</span>
          </div>
          <div class="nature-catalog">
            ${cards
              .map(
                card =>
                  `<button type="button" class="nature-preset-card" data-model="${card.id}" data-family="${card.family}">${modelArtSvg(card.id)}<span>${card.name}</span></button>`,
              )
              .join('')}
          </div>
        </section>`;
      }).join('');

  const renderSwatches = (group: string, colors: readonly string[]) =>
    colors
      .map(
        hex =>
          `<button type="button" class="color-swatch-chip" data-swatch-group="${group}" data-swatch-color="${hex}" style="background:${hex};" title="${hex}" aria-label="Selecionar cor ${hex}"></button>`,
      )
      .join('');

  const renderFlowerSwatches = () =>
    FLOWER_SWATCH_OPTIONS.map(
      ([hex, label]) =>
        `<button type="button" class="color-swatch-chip" data-swatch-group="flower" data-swatch-color="${hex}" style="background:${hex};" title="${label}" aria-label="Cor das flores: ${label}"></button>`,
    ).join('');

  return `<main class="tree-lab">
    <section class="tree-stage">
      <div class="viewport-hud">
        ${createNatureHeaderMarkup()}
        <div class="viewport-controls">
          ${createNatureCategoryMarkup(orchardMode ? 'fruits' : 'trees')}
          ${createShaderPopoverMarkup('PBR Estúdio', TREE_SHADER_ITEMS)}
          ${createNatureInspectorOpenMarkup()}
        </div>
      </div>

      <p id="tree-status" class="tree-status-toast" role="status" aria-live="polite" hidden></p>

      <canvas id="tree-canvas" tabindex="0" aria-label="Visualização 3D interativa da árvore"></canvas>

      <div id="tree-compare-ab-bar" class="compare-ab-bar" role="region" aria-label="Comparador A/B lado a lado" hidden>
        <div class="compare-ab-head">
          <div class="compare-ab-modes" role="group" aria-label="Modo de comparação A/B">
            ${TREE_COMPARE_AB_MODES.map(
              mode =>
                `<button type="button" class="compare-ab-mode-btn${mode.id === 'seed' ? ' is-active' : ''}" data-compare-mode="${mode.id}" title="${mode.description}">${mode.label}</button>`,
            ).join('')}
          </div>
          <div class="compare-ab-actions">
            <button id="tree-compare-ab-reroll" type="button" class="compare-ab-action-btn" title="Sortear nova semente B">
              <i class="ph-bold ph-dice-five" aria-hidden="true"></i><span>Nova Seed B</span>
            </button>
            <button id="tree-compare-ab-close" type="button" class="compare-ab-close-btn" title="Fechar comparador A/B" aria-label="Fechar comparador A/B">
              <i class="ph-bold ph-x" aria-hidden="true"></i>
            </button>
          </div>
        </div>
        <div id="tree-compare-ab-slots" class="compare-ab-slots" aria-live="polite"></div>
      </div>

      <div class="viewport-dock">
        <div class="viewport-toolbar" role="toolbar" aria-label="Ferramentas de câmera e inspeção">
          <button id="nature-zoom-in" type="button" class="viewport-tool" title="Aproximar (+)" aria-label="Aproximar"><i class="ph-bold ph-magnifying-glass-plus" aria-hidden="true"></i></button>
          <button id="nature-zoom-out" type="button" class="viewport-tool" title="Afastar (-)" aria-label="Afastar"><i class="ph-bold ph-magnifying-glass-minus" aria-hidden="true"></i></button>
          <button id="nature-camera-reset" type="button" class="viewport-tool" title="Enquadrar (F)" aria-label="Enquadrar câmera"><i class="ph-bold ph-corners-out" aria-hidden="true"></i></button>
          <span class="toolbar-sep" aria-hidden="true"></span>
          <button id="nature-auto-rotate" type="button" class="viewport-tool" aria-pressed="false" title="Girar automaticamente" aria-label="Girar automaticamente"><i class="ph-bold ph-arrows-clockwise" aria-hidden="true"></i></button>
          <button id="nature-grid" type="button" class="viewport-tool" aria-pressed="true" title="Mostrar/ocultar grade" aria-label="Grade do estúdio"><i class="ph-bold ph-grid-four" aria-hidden="true"></i></button>
          <button id="nature-wireframe" type="button" class="viewport-tool" aria-pressed="false" title="Modo wireframe" aria-label="Wireframe"><i class="ph-bold ph-polygon" aria-hidden="true"></i></button>
          <button id="tree-debug-colliders" type="button" class="viewport-tool" aria-pressed="false" title="Cápsulas de colisão (Física)" aria-label="Cápsulas de colisão"><i class="ph-bold ph-shield-check" aria-hidden="true"></i></button>
          <button id="tree-debug-rig" type="button" class="viewport-tool" aria-pressed="false" title="Esqueleto 3D (Rig)" aria-label="Esqueleto 3D"><i class="ph-bold ph-person-arms-spread" aria-hidden="true"></i></button>
          <button id="tree-compare-lod" type="button" class="viewport-tool" aria-pressed="false" title="Comparar LOD 0 / 1 / 2" aria-label="Comparar LOD 0, 1 e 2"><i class="ph-bold ph-stack" aria-hidden="true"></i></button>
          <button id="tree-compare-ab" type="button" class="viewport-tool" aria-pressed="false" title="Comparador A/B (Sementes, Estações, Clima)" aria-label="Comparador A/B lado a lado"><i class="ph-bold ph-columns" aria-hidden="true"></i></button>
          <span class="toolbar-sep" aria-hidden="true"></span>
          <button id="tree-focus-flowers" type="button" class="viewport-tool" title="Focar flores" aria-label="Focar flores"><i class="ph-bold ph-flower-lotus" aria-hidden="true"></i></button>
          <button id="tree-focus-wood" type="button" class="viewport-tool" title="Focar tronco e raízes" aria-label="Focar tronco e raízes"><i class="ph-bold ph-tree" aria-hidden="true"></i></button>
        </div>

        <div class="viewport-actions">
          <button id="tree-randomize" type="button" class="studio-button" title="Gerar variação aleatória nos parâmetros destravados">
            <i class="ph-bold ph-shuffle" aria-hidden="true"></i><span>Aleatório</span>
          </button>
          <button id="nature-materials-open" type="button" class="studio-button studio-materials-button" title="Abrir Estúdio de Materiais PBR">
            <i class="ph-bold ph-swatches" aria-hidden="true"></i><span>Materiais</span>
          </button>
          <div class="export-menu">
            <button id="nature-export-open" type="button" class="studio-button studio-button-primary" aria-expanded="false" aria-controls="nature-export-options">
              <i class="ph-bold ph-folder-simple-arrow-down" aria-hidden="true"></i><span>Arquivo</span><i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </button>
            <div id="nature-export-options" class="export-dropdown" hidden>
              <button id="tree-glb" type="button"><i class="ph-bold ph-cube" aria-hidden="true"></i>Exportar GLB 2.0 (.glb)</button>
              <button id="tree-glb-rigged" type="button"><i class="ph-bold ph-person-arms-spread" aria-hidden="true"></i>Exportar GLB Rigado + Vento (.glb)</button>
              <button id="tree-lod-bundle" type="button"><i class="ph-bold ph-package" aria-hidden="true"></i>Pacote Multi-LOD 0/1/2 (.zip)</button>
              <button id="tree-obj" type="button"><i class="ph-bold ph-export" aria-hidden="true"></i>Exportar OBJ + MTL (.zip)</button>
              <button id="tree-json" type="button"><i class="ph-bold ph-code" aria-hidden="true"></i>Salvar Receita (.json)</button>
              <button id="tree-html" type="button"><i class="ph-bold ph-globe" aria-hidden="true"></i>Viewer 3D (.html)</button>
              <div class="dropdown-divider"></div>
              <button type="button" data-menu-action="material-studio"><i class="ph-bold ph-swatches" aria-hidden="true"></i>Estúdio de Materiais PBR…</button>
              <button id="tree-download-all-materials" type="button"><i class="ph-bold ph-file-zip" aria-hidden="true"></i>Baixar todos os materiais (.zip)</button>
              <button type="button" data-menu-action="archive-modal"><i class="ph-bold ph-folder-open" aria-hidden="true"></i>Central de arquivos e importar…</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    ${createNatureInspectorBackdropMarkup()}
    <aside id="nature-inspector" class="tree-panel" aria-label="${orchardMode ? 'Personalização de árvores frutíferas' : 'Personalização de árvores'}">
      <div class="nature-inspector-head">
        <div class="nature-head-copy">
          <p class="nature-eyebrow">${orchardMode ? 'FLORA GEN · FRUTAS E FRUTÍFERAS · POMAR' : 'FLORA GEN · ÁRVORES'}</p>
          <h1>Personalização</h1>
          <p id="tree-active-subtitle" class="nature-subtitle">Carvalho · PBR Estúdio</p>
        </div>
        <div class="nature-head-actions">
          <button id="tree-reset" type="button" class="inspector-reset-btn" title="Restaurar preset padrão">
            <i class="ph-bold ph-arrow-counter-clockwise" aria-hidden="true"></i><span>Restaurar</span>
          </button>
          ${createNatureInspectorCloseMarkup()}
        </div>
      </div>

      <form id="tree-form" class="tree-form">
        <!-- TAB 0: MODELOS -->
        <div id="tree-tab-models-group" class="tab-content-stack">
          <div id="tree-catalog-filters" class="catalog-filter-bar" role="group" aria-label="${orchardMode ? 'Filtrar frutíferas por grupo' : 'Filtrar árvores por família'}">${filterButtons}</div>
          <div id="tree-catalog" class="catalog-sections" role="group" aria-label="${orchardMode ? 'Modelos de frutas e frutíferas' : 'Modelos de árvores'}">${catalogSections}</div>

          <details id="tree-quick-flower-card" class="nature-card flower-color-card" open hidden>
            <summary class="nature-card-head">
              <span>Cor das flores</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="tree-quick-flower-color">Tonalidade floral</label>
                  <div class="color-input-group">
                    <input id="tree-quick-flower-color" type="color" value="#f5c400" aria-label="Cor das flores">
                    <button id="tree-quick-flower-clear" type="button" class="color-reset-btn" title="Voltar à cor padrão da espécie">Natural</button>
                  </div>
                </div>
                <div class="color-swatch-row">${renderFlowerSwatches()}</div>
              </div>
              <p class="flower-color-hint">Personalize a cor da floração em tempo real (ex.: Ipê amarelo, rosa, roxo ou branco).</p>
            </div>
          </details>

          <details id="tree-recipe-gallery-card" class="nature-card" ${orchardMode ? 'hidden' : 'open'}>
            <summary class="nature-card-head">
              <span>Receitas Prontas (${CURATED_TREE_RECIPES.length})</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div id="tree-recipe-gallery" class="curated-recipe-list" role="group" aria-label="Galeria de receitas prontas de árvores">
                ${CURATED_TREE_RECIPES.map(
                  item =>
                    `<button type="button" class="curated-recipe-card" data-curated-recipe="${item.id}" aria-pressed="false">`
                    + `<span class="curated-recipe-dot" style="background:${item.accentColor}" aria-hidden="true"></span>`
                    + `<span class="curated-recipe-copy"><strong>${item.name}</strong><small>${item.subtitle}</small></span>`
                    + `<span class="curated-recipe-tag">${item.tag}</span>`
                    + `</button>`,
                ).join('')}
              </div>
            </div>
          </details>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Semente e Qualidade (LOD)</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="seed-row">
                <label class="param-compact">
                  <span>Semente (Seed)</span>
                  <input id="tree-seed" type="text" value="PC-OAK-001" maxlength="64">
                </label>
                <button id="tree-seed-dice" type="button" class="seed-dice-btn" title="Nova seed aleatória" aria-label="Gerar nova seed">
                  <i class="ph-bold ph-dice-five" aria-hidden="true"></i>
                </button>
              </div>
              <label class="param-compact">
                <span>Nível de detalhe (LOD)</span>
                <select id="tree-lod">
                  <option value="0">LOD 0 · Alto detalhe</option>
                  <option value="1">LOD 1 · Balanceado</option>
                  <option value="2">LOD 2 · Leve (distância)</option>
                </select>
              </label>
              <label class="param-compact">
                <span>Perfil de malha (Game / Mobile)</span>
                <select id="tree-budgetProfile">
                  ${Object.values(TREE_BUDGET_PROFILE_SPECS)
                    .map(spec => `<option value="${spec.id}">${spec.label}</option>`)
                    .join('')}
                </select>
              </label>
              <label class="param-compact">
                <span>Forma vegetal</span>
                <select id="tree-form-kind">
                  <option value="tree">Árvore completa</option>
                  <option value="shrub">Forma arbustiva</option>
                </select>
              </label>
              <details class="nature-sub-details">
                <summary>Avançado · Versão do motor</summary>
                <div class="nature-sub-body">
                  <label class="param-compact">
                    <span>Gerador</span>
                    <select id="tree-version">
                      <option value="10" selected>V10 · PBR completo + translucidez</option>
                      <option value="9">V9 · Copa estruturada</option>
                      <option value="8">V8 · Fusão implícita de madeira</option>
                      <option value="7">V7 · Casca celular orgânica</option>
                      <option value="6">V6 · Atlas floral baked</option>
                      <option value="5">V5 · Corolas 3D</option>
                      <option value="4">V4 · Ornamental / Ipês</option>
                      <option value="3">V3 · Sprays RGBA</option>
                      <option value="2">V2 · Low-poly clássico</option>
                      <option value="1">V1 · Legado</option>
                    </select>
                  </label>
                  <select id="tree-style" hidden>
                    ${treeStyles.map(style => `<option value="${style}">${getTreeStyleDisplayLabel(style)}</option>`).join('')}
                  </select>
                  <select id="tree-species" hidden>
                    <option value="oak">Carvalho</option>
                    <option value="willow">Salgueiro</option>
                    <option value="maple">Bordo</option>
                    <option value="birch">Bétula</option>
                    <option value="ginkgo">Ginkgo</option>
                    <option value="aspen">Álamo</option>
                    <option value="pine">Pinheiro</option>
                    <option value="spruce">Abeto</option>
                    <option value="cypress">Cipreste</option>
                    <option value="araucaria">Araucária</option>
                    <option value="sequoia">Sequoia</option>
                    <option value="cedar">Cedro-do-Líbano</option>
                    <option value="palm">Palmeira</option>
                    <option value="coconut">Coqueiro</option>
                    <option value="baobab">Baobá</option>
                    <option value="banyan">Figueira</option>
                    <option value="eucalyptus">Eucalipto</option>
                    <option value="jatoba">Jatobá</option>
                    <option value="bonsai">Bonsai</option>
                    <option value="olive">Oliveira</option>
                    <option value="mangrove">Mangue-vermelho</option>
                    <option value="dragon-tree">Árvore-do-Dragão</option>
                    <option value="apple">Macieira</option>
                    <option value="orange">Laranjeira</option>
                    <option value="lemon">Limoeiro</option>
                    <option value="mango">Mangueira</option>
                    <option value="jabuticaba">Jabuticabeira</option>
                    <option value="peach">Pessegueiro</option>
                  </select>
                  <select id="tree-ornamental" hidden>
                    <option value="">Nenhum</option>
                    <option value="ipe-yellow">Ipê-amarelo</option>
                    <option value="ipe-pink">Ipê-rosa</option>
                    <option value="ipe-purple">Ipê-roxo</option>
                    <option value="ipe-white">Ipê-branco</option>
                    <option value="jacaranda">Jacarandá-mimoso</option>
                    <option value="flamboyant">Flamboyant</option>
                    <option value="cherry">Cerejeira</option>
                    <option value="quaresmeira">Quaresmeira</option>
                    <option value="manaca">Manacá-da-serra</option>
                    <option value="magnolia">Magnólia</option>
                    <option value="paineira">Paineira</option>
                    <option value="acacia">Acácia</option>
                  </select>
                </div>
              </details>
            </div>
          </details>
        </div>

        <!-- TAB 1: GEOMETRIA -->
        <div id="tree-tab-geometry-group" class="tab-content-stack">
          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Dimensões e Tronco</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <label class="param-compact">
                <span>Idade da árvore</span>
                <select id="tree-age">
                  <option value="young">Jovem</option>
                  <option value="adult" selected>Adulta</option>
                  <option value="old">Madura / Antiga</option>
                </select>
              </label>
              <label class="param-compact">
                <span>Crescimento contínuo: <strong id="tree-growthYears-stage">Preset</strong></span>
                <input id="tree-growthYears" type="range" min="0" max="120" step="1" value="0">
              </label>
              ${createNumberField('tree-height', 'Altura (m)', 1.5, 12, 0.1, 5.2, 'height')}
              ${createNumberField('tree-trunkRadius', 'Raio do tronco (m)', 0.06, 0.9, 0.01, 0.32, 'trunkRadius')}
              ${createNumberField('tree-curvature', 'Curvatura do tronco', 0, 1, 0.05, 0.26, 'curvature')}
              ${createNumberField('tree-rootExposure', 'Exposição das raízes', 0, 1, 0.05, 0.65, 'rootExposure')}
            </div>
          </details>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Arquitetura dos Ramos</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              ${createNumberField('tree-density', 'Densidade de ramificação', 0.2, 1, 0.05, 0.82, 'density')}
              ${createNumberField('tree-branchStart', 'Altura inicial dos ramos', 0.15, 0.7, 0.02, 0.32, 'branchStart')}
              ${createNumberField('tree-branchSpread', 'Abertura dos ramos', 0.55, 1.5, 0.05, 1, 'branchSpread')}
              ${createNumberField('tree-branchVariation', 'Variação orgânica', 0, 1, 0.05, 0.65, 'branchVariation')}
              ${createNumberField('tree-asymmetry', 'Assimetria natural', 0, 1, 0.05, 0.3, 'asymmetry')}
            </div>
          </details>

          <details id="tree-roots-card" class="nature-card">
            <summary class="nature-card-head">
              <span>Raízes e Fusão Lenhosa</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              ${createNumberField('tree-rootFlare', 'Contraforte basal', 0, 1.4, 0.05, 0.65, 'rootFlare')}
              ${createNumberField('tree-rootCount', 'Número de raízes', 3, 9, 1, 6, 'rootCount')}
              ${createNumberField('tree-rootLength', 'Alcance das raízes', 1, 6, 0.1, 3.2, 'rootLength')}
              ${createNumberField('tree-woodTwist', 'Torção do tronco', 0, 1, 0.05, 0.35, 'woodTwist')}
              ${createNumberField('tree-junctionBlend', 'Suavidade das junções', 0, 1, 0.05, 0.55, 'junctionBlend')}
              ${createNumberField('tree-woodResolution', 'Resolução da malha', 48, 112, 4, 88, 'woodResolution')}
            </div>
          </details>
        </div>

        <!-- TAB 2: COPA & FLORA -->
        <div id="tree-tab-canopy-group" class="tab-content-stack">
          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Copa e Folhagem</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="two-col-selects">
                <label class="param-compact">
                  <span>Estação</span>
                  <select id="tree-season">
                    <option value="spring">Primavera</option>
                    <option value="summer" selected>Verão</option>
                    <option value="autumn">Outono</option>
                    <option value="winter">Inverno</option>
                  </select>
                </label>
                <label class="param-compact">
                  <span>Saúde</span>
                  <select id="tree-health">
                    <option value="healthy" selected>Saudável</option>
                    <option value="dry">Seca</option>
                    <option value="dead">Morta</option>
                  </select>
                </label>
              </div>
              <label class="param-compact">
                <span>Condição ambiental</span>
                <select id="tree-condition">
                  ${ENVIRONMENTAL_CONDITION_CATALOG.map(
                    item => `<option value="${item.id}">${item.label}</option>`,
                  ).join('')}
                </select>
              </label>
              <div class="two-col-selects">
                <label class="param-compact">
                  <span>Formato da folha</span>
                  <select id="tree-leafShape">
                    <option value="default" selected>Padrão</option>
                    <option value="ovate">Ovada</option>
                    <option value="elliptic">Elíptica</option>
                    <option value="lanceolate">Lanceolada</option>
                    <option value="cordate">Cordiforme</option>
                    <option value="fiddle">Violino</option>
                    <option value="spatulate">Espatulada</option>
                    <option value="bilobed">Bilobada (Ginkgo)</option>
                    <option value="mitten">Mitten</option>
                    <option value="lobed">Lobada</option>
                  </select>
                </label>
                <label class="param-compact">
                  <span>Margem foliar</span>
                  <select id="tree-leafMargin">
                    <option value="default" selected>Padrão</option>
                    <option value="entire">Inteira (Lisa)</option>
                    <option value="serrate">Serrilhada</option>
                    <option value="doubly-serrate">Dupl. serrilhada</option>
                    <option value="crenate">Crenada</option>
                    <option value="spiny">Espinhosa</option>
                    <option value="sinuate">Sinuosa</option>
                  </select>
                </label>
              </div>
              <label class="param-compact">
                <span>Silhueta da copa</span>
                <select id="tree-crownShape">
                  <option value="natural">Natural</option>
                  <option value="rounded">Arredondada</option>
                  <option value="columnar">Colunar</option>
                  <option value="open">Aberta</option>
                  <option value="spreading">Espraiada</option>
                </select>
              </label>
              ${createNumberField('tree-crownWidth', 'Largura da copa', 0.45, 1.5, 0.05, 1, 'crownWidth')}
              ${createNumberField('tree-leafDensity', 'Densidade de folhas', 0, 1, 0.05, 1, 'leafDensity')}
              ${createNumberField('tree-leafScale', 'Escala das folhas', 0.45, 1.7, 0.05, 1, 'leafScale')}
              <label class="param-compact">
                <span>Opacidade da copa (Preview): <strong id="tree-canopy-opacity-val">100%</strong></span>
                <input id="tree-canopy-opacity" type="range" min="0.25" max="1" step="0.05" value="1">
              </label>
              ${createNumberField('tree-crownFill', 'Preenchimento interno', 0, 1, 0.05, 0.65, 'crownFill')}
              ${createNumberField('tree-crownLobes', 'Lobos da copa', 2, 9, 1, 5, 'crownLobes')}
              ${createNumberField('tree-crownDepth', 'Altura dos lobos', 0.55, 1.5, 0.05, 1, 'crownDepth')}
              ${createNumberField('tree-crownGap', 'Aberturas na copa', 0, 1, 0.05, 0.3, 'crownGap')}
            </div>
          </details>

          <details id="tree-flowers-card" class="nature-card" open>
            <summary class="nature-card-head">
              <span>Floração e Cachos</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="two-col-selects">
                <label class="param-compact">
                  <span>Estágio</span>
                  <select id="tree-bloomStage">
                    <option value="foliage">Folhagem</option>
                    <option value="buds">Botões</option>
                    <option value="bloom">Floração cheia</option>
                    <option value="fading">Final</option>
                    <option value="bare">Sem folhas</option>
                  </select>
                </label>
                <label class="param-compact">
                  <span>Geometria floral</span>
                  <select id="tree-flowerModel">
                    <option value="corolla">Corolas 3D</option>
                    <option value="hybrid">Híbrido (3D + Atlas)</option>
                    <option value="baked">Cachos Baked</option>
                    <option value="cards">Cards leves</option>
                  </select>
                </label>
              </div>
              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="tree-bloom-flower-color">Cor das flores</label>
                  <div class="color-input-group">
                    <input id="tree-bloom-flower-color" type="color" value="#f5c400" aria-label="Cor das flores">
                    <button id="tree-bloom-flower-clear" type="button" class="color-reset-btn" title="Voltar à cor padrão da espécie">Natural</button>
                  </div>
                </div>
                <div class="color-swatch-row">${renderFlowerSwatches()}</div>
              </div>
              ${createNumberField('tree-flowerDensity', 'Densidade floral', 0, 1, 0.05, 0.85, 'flowerDensity')}
              ${createNumberField('tree-flowerScale', 'Escala das flores', 0.5, 1.6, 0.05, 1, 'flowerScale')}
              ${createNumberField('tree-corollaFraction', 'Fração de corolas 3D', 0, 1, 0.05, 0.3, 'corollaFraction')}
              <details class="nature-sub-details">
                <summary>Detalhes botânicos dos cachos</summary>
                <div class="nature-sub-body">
                  ${createNumberField('tree-flowerDiameter', 'Diâmetro da flor (m)', 0.04, 0.25, 0.01, 0.12, 'flowerDiameter')}
                  ${createNumberField('tree-flowersPerCluster', 'Flores por cacho', 3, 18, 1, 8, 'flowersPerCluster')}
                  ${createNumberField('tree-clusterSpread', 'Raio do cacho (m)', 0.05, 0.6, 0.02, 0.28, 'clusterSpread')}
                  ${createNumberField('tree-clusterDepth', 'Profundidade do cacho', 0.3, 1.5, 0.05, 0.8, 'clusterDepth')}
                  ${createNumberField('tree-bloomOpening', 'Abertura das pétalas', 0.15, 1.2, 0.05, 0.86, 'bloomOpening')}
                  ${createNumberField('tree-tubeRatio', 'Alongamento tubular', 0.5, 1.8, 0.05, 1, 'tubeRatio')}
                  ${createNumberField('tree-petalRuffle', 'Ondulação da borda', 0, 0.25, 0.01, 0.1, 'petalRuffle')}
                  ${createNumberField('tree-cardBend', 'Curvatura do card', 0, 0.4, 0.02, 0.16, 'cardBend')}
                </div>
              </details>
            </div>
          </details>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Simulação de Vento GPU</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div id="tree-wind-presets" class="catalog-filter-bar" role="group" aria-label="Presets de vento GPU">
                <button type="button" class="catalog-filter-btn is-active" data-wind-preset="0" data-wind-speed="1" aria-pressed="true">Calmo</button>
                <button type="button" class="catalog-filter-btn" data-wind-preset="0.45" data-wind-speed="1.1" aria-pressed="false">Brisa</button>
                <button type="button" class="catalog-filter-btn" data-wind-preset="1.05" data-wind-speed="1.6" aria-pressed="false">Forte</button>
                <button type="button" class="catalog-filter-btn" data-wind-preset="1.75" data-wind-speed="2.3" aria-pressed="false">Tempestade</button>
              </div>
              ${createNumberField('tree-wind-strength', 'Força do vento', 0, 2, 0.05, 0, 'windStrength')}
              ${createNumberField('tree-wind-speed', 'Velocidade', 0, 3, 0.1, 1, 'windSpeed')}
              ${createNumberField('tree-wind-direction', 'Direção (rad)', 0, 6.28, 0.1, 0.5, 'windDirection')}
            </div>
          </details>
        </div>

        <!-- TAB 3: APARÊNCIA -->
        <div id="tree-tab-appearance-group" class="tab-content-stack">
          <div class="material-studio-launcher">
            <div class="ms-launcher-head">
              <div>
                <strong>Estúdio de Materiais PBR</strong>
                <p>Visualize Albedo, Normal, Roughness, AO e Height, envie suas próprias texturas ou baixe tudo em ZIP.</p>
              </div>
            </div>
            <div id="tree-material-thumbs" class="ms-launcher-thumbs"></div>
            <div class="ms-launcher-actions">
              <button id="tree-open-material-studio" type="button" class="flora-btn-primary">
                <i class="ph-bold ph-swatches" aria-hidden="true"></i>Abrir Estúdio de Materiais
              </button>
              <button id="tree-quick-zip" type="button" class="flora-btn-secondary" title="Baixar todos os mapas PBR em ZIP">
                <i class="ph-bold ph-file-zip" aria-hidden="true"></i>ZIP
              </button>
            </div>
          </div>

          <fieldset id="tree-style-options" class="tree-group" hidden></fieldset>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Paletas Botânicas</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="botanical-palette-grid">
                ${BOTANICAL_PALETTES.map(
                  palette => `<button type="button" class="botanical-palette-btn" data-botanical-palette="${palette.id}" title="${palette.description}">
                    <span class="botanical-palette-swatches" aria-hidden="true">
                      <span class="botanical-palette-dot" style="background:${palette.barkColor};"></span>
                      <span class="botanical-palette-dot" style="background:${palette.leafColor};"></span>
                      <span class="botanical-palette-dot" style="background:${palette.flowerColor};"></span>
                    </span>
                    <span class="botanical-palette-name">${palette.name}</span>
                  </button>`,
                ).join('')}
              </div>
            </div>
          </details>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Cores Botânicas</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="tree-leaf-color">Folhagem</label>
                  <div class="color-input-group">
                    <input id="tree-leaf-color" type="color" value="#487c2f">
                    <button id="tree-leaf-color-clear" type="button" class="color-reset-btn" title="Voltar à cor natural da espécie">Natural</button>
                  </div>
                </div>
                <div class="color-swatch-row">${renderSwatches('leaf', LEAF_SWATCHES)}</div>
              </div>

              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="tree-bark-color">Casca / Tronco</label>
                  <div class="color-input-group">
                    <input id="tree-bark-color" type="color" value="#544030">
                    <button id="tree-bark-color-clear" type="button" class="color-reset-btn" title="Voltar à casca natural da espécie">Natural</button>
                  </div>
                </div>
                <div class="color-swatch-row">${renderSwatches('bark', BARK_SWATCHES)}</div>
              </div>

              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="tree-flower-color">Cor das flores</label>
                  <div class="color-input-group">
                    <input id="tree-flower-color" type="color" value="#f5c400">
                    <button id="tree-flower-color-clear" type="button" class="color-reset-btn" title="Voltar à cor padrão">Natural</button>
                  </div>
                </div>
                <div class="color-swatch-row">${renderFlowerSwatches()}</div>
              </div>
            </div>
          </details>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Superfície, Casca e Luz</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              ${createNumberField('tree-surfaceRoughness', 'Rugosidade global', 0.15, 1, 0.02, 0.68, 'surfaceRoughness')}
              ${createNumberField('tree-leafTransmission', 'Translucidez foliar', 0, 1, 0.05, 0.34, 'leafTransmission')}
              ${createNumberField('tree-flowerTransmission', 'Translucidez floral', 0, 1, 0.05, 0.48, 'flowerTransmission')}
              ${createNumberField('tree-barkRelief', 'Relevo da casca', 0, 1, 0.05, 0.8, 'barkRelief')}
              ${createNumberField('tree-barkScale', 'Escala da casca', 0.5, 3, 0.1, 1.4, 'barkScale')}
              ${createNumberField('tree-barkFissures', 'Fissuras da casca', 0, 1, 0.05, 0.75, 'barkFissures')}
              ${createNumberField('tree-barkFibers', 'Fibras lenhosas', 0, 1, 0.05, 0.65, 'barkFibers')}
              ${createNumberField('tree-barkWeathering', 'Intemperismo', 0, 1, 0.05, 0.45, 'barkWeathering')}
              ${createNumberField('tree-moss', 'Musgo', 0, 1, 0.05, 0.15, 'moss')}
              ${createNumberField('tree-lichen', 'Líquen', 0, 1, 0.05, 0.15, 'lichen')}
            </div>
          </details>
        </div>

        <input id="tree-import" type="file" accept="application/json" hidden>
      </form>
    </aside>
  </main>`;
}

export interface TreeLabStartOptions {
  readonly initialOrchardSpecies?: OrchardSpecies;
}

export function mountTreeLab(root: HTMLElement, options: TreeLabStartOptions = {}): void {
  const orchardMode = Boolean(options.initialOrchardSpecies);
  const initialSpecies: TreeSpecies = options.initialOrchardSpecies ?? 'oak';
  document.title = orchardMode ? 'Flora Gen · Frutas e Frutíferas' : 'Flora Gen · Árvores';
  root.innerHTML = createTreeLabMarkup(orchardMode);

  const canvas = requireControl<HTMLCanvasElement>('tree-canvas');
  const form = requireControl<HTMLFormElement>('tree-form');
  const status = requireControl<HTMLElement>('tree-status');
  const metrics = requireControl<HTMLElement>('tree-metrics');
  const activeSubtitle = requireControl<HTMLElement>('tree-active-subtitle');
  const catalog = requireControl<HTMLElement>('tree-catalog');
  const inspector = requireControl<HTMLElement>('nature-inspector');
  const styleOptionsRoot = requireControl<HTMLFieldSetElement>('tree-style-options');
  const styleLabel = inspector.ownerDocument.querySelector<HTMLElement>('[data-style-label]')!;
  const materialThumbsEl = requireControl<HTMLElement>('tree-material-thumbs');

  organizeNatureInspector(inspector, [
    { name: 'Modelos', icon: 'ph-tree', nodes: [requireControl('tree-tab-models-group')] },
    { name: 'Geometria', icon: 'ph-cube', nodes: [requireControl('tree-tab-geometry-group')] },
    { name: 'Copa & Flora', icon: 'ph-flower-lotus', nodes: [requireControl('tree-tab-canopy-group')] },
    { name: 'Aparência', icon: 'ph-palette', nodes: [requireControl('tree-tab-appearance-group')] },
  ]);

  const versionSelect = requireControl<HTMLSelectElement>('tree-version');
  const styleSelect = requireControl<HTMLSelectElement>('tree-style');
  const speciesSelect = requireControl<HTMLSelectElement>('tree-species');
  const ornamentalSelect = requireControl<HTMLSelectElement>('tree-ornamental');
  const formKindSelect = requireControl<HTMLSelectElement>('tree-form-kind');
  const seasonSelect = requireControl<HTMLSelectElement>('tree-season');
  const ageSelect = requireControl<HTMLSelectElement>('tree-age');
  const healthSelect = requireControl<HTMLSelectElement>('tree-health');
  const lodSelect = requireControl<HTMLSelectElement>('tree-lod');
  const budgetProfileSelect = requireControl<HTMLSelectElement>('tree-budgetProfile');
  const conditionSelect = requireControl<HTMLSelectElement>('tree-condition');
  const leafShapeSelect = requireControl<HTMLSelectElement>('tree-leafShape');
  const leafMarginSelect = requireControl<HTMLSelectElement>('tree-leafMargin');
  const growthYearsInput = requireControl<HTMLInputElement>('tree-growthYears');
  const growthYearsStageLabel = requireControl<HTMLElement>('tree-growthYears-stage');
  const canopyOpacityInput = requireControl<HTMLInputElement>('tree-canopy-opacity');
  const canopyOpacityVal = requireControl<HTMLElement>('tree-canopy-opacity-val');
  const seedInput = requireControl<HTMLInputElement>('tree-seed');
  const bloomStageSelect = requireControl<HTMLSelectElement>('tree-bloomStage');
  const crownShapeSelect = requireControl<HTMLSelectElement>('tree-crownShape');
  const flowerModelSelect = requireControl<HTMLSelectElement>('tree-flowerModel');
  const debugCollidersBtn = requireControl<HTMLButtonElement>('tree-debug-colliders');
  const debugRigBtn = requireControl<HTMLButtonElement>('tree-debug-rig');
  const compareLodBtn = requireControl<HTMLButtonElement>('tree-compare-lod');
  const compareAbBtn = requireControl<HTMLButtonElement>('tree-compare-ab');
  const compareAbBar = requireControl<HTMLElement>('tree-compare-ab-bar');
  const compareAbSlotsEl = requireControl<HTMLElement>('tree-compare-ab-slots');
  const compareAbRerollBtn = requireControl<HTMLButtonElement>('tree-compare-ab-reroll');
  const compareAbCloseBtn = requireControl<HTMLButtonElement>('tree-compare-ab-close');
  const recipeGalleryEl = requireControl<HTMLElement>('tree-recipe-gallery');

  const leafColorInput = requireControl<HTMLInputElement>('tree-leaf-color');
  const barkColorInput = requireControl<HTMLInputElement>('tree-bark-color');
  const flowerColorInput = requireControl<HTMLInputElement>('tree-flower-color');
  const quickFlowerCard = requireControl<HTMLElement>('tree-quick-flower-card');
  const quickFlowerColorInput = requireControl<HTMLInputElement>('tree-quick-flower-color');
  const bloomFlowerColorInput = requireControl<HTMLInputElement>('tree-bloom-flower-color');
  const quickFlowerClearBtn = requireControl<HTMLButtonElement>('tree-quick-flower-clear');
  const bloomFlowerClearBtn = requireControl<HTMLButtonElement>('tree-bloom-flower-clear');
  const appearanceFlowerClearBtn = requireControl<HTMLButtonElement>('tree-flower-color-clear');

  const numberControl = (id: string) => requireControl<HTMLInputElement>(id);
  const styleControls = bindStyleControls(styleOptionsRoot);
  const syncSliders = bindNumericSliders(form);
  const locks = createParameterLockStore();
  attachParameterLocks(form, locks);

  const requestedCuratedId = !orchardMode
    ? new URLSearchParams(window.location.search).get('recipe')
    : null;
  const requestedCurated = requestedCuratedId ? findCuratedTreeRecipe(requestedCuratedId) : undefined;
  const initialSeed = orchardMode ? `PC-${initialSpecies.slice(0, 4).toUpperCase()}-001` : 'PC-OAK-001';
  let recipe = requestedCurated
    ? requestedCurated.buildRecipe()
    : orchardMode
      ? parseTreeRecipe({
          ...createTreeRecipe(initialSpecies, initialSeed),
          generatorVersion: 10,
          parameters: createSpeciesPresetParameters(initialSpecies, 10),
        })
      : createTreeRecipe('oak', 'PC-OAK-001');
  let activeCuratedRecipeId: string | null = requestedCurated?.id ?? null;
  let asset: TreeAsset | undefined;
  let currentBundle: TreePbrBundle | undefined;
  let currentPacks: Partial<Record<MaterialSlotId, ProceduralSlotPack>> = {};
  let hasCustomLeafColor = false;
  let hasCustomBarkColor = false;
  let hasCustomFlowerColor = false;
  let collidersVisible = false;
  let rigVisible = false;
  let compareLodActive = false;
  let compareAbActive = false;
  let compareAbMode: TreeCompareAbMode = 'seed';
  let compareAbSeedVariant = 1;
  let compareAbSeed = deriveCompareSeed(recipe.seed, compareAbSeedVariant);
  let activeCompareAbPlan: TreeCompareAbPlan | null = null;

  const history = createRecipeHistory<TreeRecipe>(recipe);
  const overrides = new MaterialOverrideManager();

  const viewport = createTreeViewport(canvas, () => {
    if (!asset) return;
    const meshCount = asset.metadata.materialSlots.length;
    const triText = Math.round(asset.triangles).toLocaleString('pt-BR');
    const sizeText = formatMeshEstimateKb(asset.triangles);
    metrics.textContent = `${triText} tris · ${meshCount} ${meshCount === 1 ? 'malha' : 'malhas'} · ${sizeText}`;
  });

  function disposeCurrentPacks(): void {
    for (const pack of Object.values(currentPacks)) {
      pack?.dispose();
    }
    currentPacks = {};
  }

  function buildProceduralTextureFactory(
    targetRecipe: TreeRecipe,
    resolution: number,
  ): { factory: VegetationTextureFactory; bundle: TreePbrBundle; packs: Partial<Record<MaterialSlotId, ProceduralSlotPack>> } {
    const bundle = createTreePbrBundle(targetRecipe, resolution);
    const barkPack = createPbrTexturePack('bark', bundle.bark, true);
    const foliagePack = createPbrTexturePack('foliage', bundle.foliage, false);
    const flowerPack = createPbrTexturePack('flowers', bundle.flowers, false);
    const packs: Partial<Record<MaterialSlotId, ProceduralSlotPack>> = {
      bark: barkPack,
      foliage: foliagePack,
      flowers: flowerPack,
    };

    const factory: VegetationTextureFactory = (kind: VegetationTextureKind) => {
      switch (kind) {
        case 'bark':
          return barkPack.textures.albedo;
        case 'normal':
          return barkPack.textures.normal;
        case 'roughness':
          return barkPack.textures.roughness;
        case 'barkAo':
          return barkPack.textures.ao;
        case 'foliage':
          return foliagePack.textures.albedo;
        case 'foliageNormal':
          return foliagePack.textures.normal;
        case 'foliageRoughness':
          return foliagePack.textures.roughness;
        case 'foliageAo':
          return foliagePack.textures.ao;
        case 'flowers':
          return flowerPack.textures.albedo;
        case 'flowerNormal':
          return flowerPack.textures.normal;
        case 'flowerRoughness':
          return flowerPack.textures.roughness;
        case 'flowerAo':
          return flowerPack.textures.ao;
      }
    };

    return { factory, bundle, packs };
  }

  function getActiveMaterialSnapshots(): StudioMaterialSnapshot[] {
    const slots: StudioMaterialSnapshot[] = [];
    const seen = new Set<MaterialSlotId>();
    const liveBySlot = new Map<MaterialSlotId, Three.MeshStandardMaterial>();

    asset?.group.traverse(object => {
      if (!(object instanceof Three.Mesh)) return;
      const mat = Array.isArray(object.material) ? object.material[0] : object.material;
      const name = object.name.toLowerCase();
      let slotId: MaterialSlotId | undefined;
      if (name.includes('bark')) slotId = 'bark';
      else if (name.includes('foliage')) slotId = 'foliage';
      else if (name.includes('corolla')) slotId = 'corollas';
      else if (name.includes('flower')) slotId = 'flowers';
      if (slotId && !seen.has(slotId)) {
        seen.add(slotId);
        if (mat instanceof Three.MeshStandardMaterial) liveBySlot.set(slotId, mat);
      }
    });

    if (seen.size === 0) {
      seen.add('bark');
      seen.add('foliage');
    }

    for (const slotId of seen) {
      const pixels =
        slotId === 'bark'
          ? currentBundle?.bark
          : slotId === 'foliage'
            ? currentBundle?.foliage
            : slotId === 'flowers' || slotId === 'corollas'
              ? currentBundle?.flowers
              : undefined;
      slots.push({
        slotId,
        meta: MATERIAL_SLOT_META[slotId],
        pixels,
        liveMaterial: liveBySlot.get(slotId),
      });
    }
    return slots;
  }

  function renderMaterialLauncherThumbs(): void {
    const slots = getActiveMaterialSnapshots();
    materialThumbsEl.innerHTML = '';
    for (const slot of slots) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ms-mini-slot';
      const custom = overrides.getState(slot.slotId).customChannels.albedo;
      let thumbSrc = '';
      if (custom) {
        thumbSrc = custom.previewDataUrl;
      } else if (slot.pixels) {
        thumbSrc = pixelChannelToCanvas(slot.pixels, 'albedo').toDataURL('image/png');
      }
      btn.innerHTML = `
        <span class="ms-mini-swatch">${thumbSrc ? `<img src="${thumbSrc}" alt="">` : ''}</span>
        <span class="ms-mini-name">${slot.meta.label.split(' ')[0]}</span>
      `;
      btn.addEventListener('click', () => materialStudio.open(slot.slotId));
      materialThumbsEl.appendChild(btn);
    }
  }

  const materialStudio = createMaterialStudioModal({
    getAssetSlug: () => `flora-gen-${recipe.parameters.ornamental ?? recipe.parameters.species}`,
    getAssetTitle: () => `${getTreeModelTitle(recipe)} · ${getTreeStyleDisplayLabel(recipe.style)}`,
    getSlots: getActiveMaterialSnapshots,
    overrides,
    onApplyLive: () => {
      if (!asset) return;
      overrides.applyToGroup(asset.group, currentPacks);
      renderMaterialLauncherThumbs();
      viewport.redraw();
    },
    onResolutionChange: () => {
      render(recipe, true, false);
    },
    onNotify: (msg, isErr) => setNatureStatus(status, msg, isErr),
  });

  async function downloadAllMaterialsZip(): Promise<void> {
    try {
      setNatureStatus(status, 'Gerando pacote ZIP de materiais PBR…');
      const zip = await buildMaterialsZipBundle(
        `flora-gen-${recipe.parameters.ornamental ?? recipe.parameters.species}`,
        getActiveMaterialSnapshots(),
        overrides,
      );
      const name = `flora-gen-${recipe.parameters.ornamental ?? recipe.parameters.species}-materiais-pbr.zip`;
      downloadBlob(name, new Blob([zip.buffer as ArrayBuffer], { type: 'application/zip' }));
      setNatureStatus(status, `Pacote PBR salvo (${name}).`);
    } catch (error) {
      setNatureStatus(status, error instanceof Error ? error.message : 'Falha ao gerar ZIP.', true);
    }
  }

  const archiveModal = createArchiveModal({
    onExportGlb: () => requireControl<HTMLButtonElement>('tree-glb').click(),
    onExportObj: () => requireControl<HTMLButtonElement>('tree-obj').click(),
    onExportJson: () => requireControl<HTMLButtonElement>('tree-json').click(),
    onExportHtml: () => requireControl<HTMLButtonElement>('tree-html').click(),
    onOpenMaterialStudio: () => materialStudio.open(),
    onDownloadAllMaterialsZip: () => void downloadAllMaterialsZip(),
    onTriggerImportFile: () => requireControl<HTMLInputElement>('tree-import').click(),
    onImportJsonText: text => {
      try {
        const migrated = migrateAndParseTreeRecipe(JSON.parse(text) as unknown);
        render(migrated.recipe, false, true);
        setNatureStatus(status, formatMigrationStatus(migrated));
      } catch (error) {
        setNatureStatus(status, error instanceof Error ? error.message : 'JSON de receita inválido.', true);
      }
    },
  });

  const workspace = bindNatureWorkspace({
    viewport,
    onSelectShader: styleValue => {
      const nextStyle = styleValue as TreeStyle;
      const nextVersion = nextStyle === 'faceted' ? recipe.generatorVersion : 10;
      const nextRecipe = parseTreeRecipe({
        ...recipe,
        style: nextStyle,
        generatorVersion: nextVersion,
        styleOptions: nextStyle === 'faceted' ? undefined : recipe.styleOptions,
      });
      render(nextRecipe, true, true);
    },
    onUndo: () => {
      const prev = history.undo();
      if (!prev) return;
      render(prev, true, false);
      setNatureStatus(status, 'Alteração desfeita.');
    },
    onRedo: () => {
      const next = history.redo();
      if (!next) return;
      render(next, true, false);
      setNatureStatus(status, 'Alteração refeita.');
    },
    onOpenMaterialStudio: () => materialStudio.open(),
    onOpenArchiveModal: () => archiveModal.open(),
  });

  function applyWindFromControls(): void {
    viewport.setWind(
      Number(numberControl('tree-wind-strength').value),
      Number(numberControl('tree-wind-speed').value),
      Number(numberControl('tree-wind-direction').value),
    );
  }

  function syncForm(current: TreeRecipe): void {
    const p = current.parameters;
    const version = current.generatorVersion;
    versionSelect.value = String(version);
    styleSelect.value = current.style;
    speciesSelect.value = p.species;
    ornamentalSelect.value = p.ornamental ?? '';
    formKindSelect.value = p.form ?? 'tree';
    seasonSelect.value = p.season;
    ageSelect.value = p.age;
    healthSelect.value = p.health;
    lodSelect.value = String(current.lod);
    budgetProfileSelect.value = p.budgetProfile ?? 'studio';
    conditionSelect.value = p.condition ?? 'none';
    leafShapeSelect.value = p.leafShape ?? 'default';
    leafMarginSelect.value = p.leafMargin ?? 'default';
    const growthYears = p.growthYears ?? 0;
    growthYearsInput.value = String(growthYears);
    growthYearsStageLabel.textContent =
      growthYears > 0
        ? `${growthYears} anos · ${simulateTreeGrowth({ ageYears: growthYears }).stage}`
        : 'Preset';
    seedInput.value = current.seed;
    bloomStageSelect.value = p.bloomStage ?? (p.ornamental ? 'bloom' : vegetationDefaults.bloomStage);
    crownShapeSelect.value = p.crownShape ?? vegetationDefaults.crownShape;
    flowerModelSelect.value = p.flowerModel ?? 'corolla';

    numberControl('tree-height').value = String(p.height);
    numberControl('tree-trunkRadius').value = String(p.trunkRadius);
    numberControl('tree-curvature').value = String(p.curvature);
    numberControl('tree-crownWidth').value = String(p.crownWidth);
    numberControl('tree-density').value = String(p.density);
    numberControl('tree-rootExposure').value = String(p.rootExposure);

    numberControl('tree-branchStart').value = String(p.branchStart ?? vegetationDefaults.branchStart);
    numberControl('tree-branchSpread').value = String(p.branchSpread ?? vegetationDefaults.branchSpread);
    numberControl('tree-asymmetry').value = String(p.asymmetry ?? vegetationDefaults.asymmetry);
    numberControl('tree-leafDensity').value = String(p.leafDensity ?? vegetationDefaults.leafDensity);
    numberControl('tree-leafScale').value = String(p.leafScale ?? vegetationDefaults.leafScale);
    numberControl('tree-flowerDensity').value = String(p.flowerDensity ?? vegetationDefaults.flowerDensity);
    numberControl('tree-flowerScale').value = String(p.flowerScale ?? vegetationDefaults.flowerScale);
    numberControl('tree-barkRelief').value = String(p.barkRelief ?? vegetationDefaults.barkRelief);
    numberControl('tree-moss').value = String(p.moss ?? vegetationDefaults.moss);

    numberControl('tree-corollaFraction').value = String(p.corollaFraction ?? 0.3);
    numberControl('tree-flowerDiameter').value = String(p.flowerDiameter ?? flowerDefaultsV5.flowerDiameter);
    numberControl('tree-flowersPerCluster').value = String(p.flowersPerCluster ?? flowerDefaultsV5.flowersPerCluster);
    numberControl('tree-clusterSpread').value = String(p.clusterSpread ?? flowerDefaultsV5.clusterSpread);
    numberControl('tree-clusterDepth').value = String(p.clusterDepth ?? flowerDefaultsV5.clusterDepth);
    numberControl('tree-bloomOpening').value = String(p.bloomOpening ?? flowerDefaultsV5.bloomOpening);
    numberControl('tree-tubeRatio').value = String(p.tubeRatio ?? flowerDefaultsV5.tubeRatio);
    numberControl('tree-petalRuffle').value = String(p.petalRuffle ?? flowerDefaultsV5.petalRuffle);
    numberControl('tree-cardBend').value = String(p.cardBend ?? flowerDefaultsV5.cardBend);

    numberControl('tree-rootFlare').value = String(p.rootFlare ?? woodDefaultsV7.rootFlare);
    numberControl('tree-rootCount').value = String(p.rootCount ?? woodDefaultsV7.rootCount);
    numberControl('tree-woodTwist').value = String(p.woodTwist ?? woodDefaultsV7.woodTwist);
    numberControl('tree-branchVariation').value = String(p.branchVariation ?? woodDefaultsV7.branchVariation);
    numberControl('tree-barkScale').value = String(p.barkScale ?? woodDefaultsV7.barkScale);
    numberControl('tree-barkFissures').value = String(p.barkFissures ?? woodDefaultsV7.barkFissures);
    numberControl('tree-lichen').value = String(p.lichen ?? woodDefaultsV7.lichen);

    numberControl('tree-rootLength').value = String(p.rootLength ?? fusionDefaultsV8.rootLength);
    numberControl('tree-junctionBlend').value = String(p.junctionBlend ?? fusionDefaultsV8.junctionBlend);
    numberControl('tree-woodResolution').value = String(p.woodResolution ?? fusionDefaultsV8.woodResolution);

    numberControl('tree-crownFill').value = String(p.crownFill ?? crownDefaultsV9.crownFill);
    numberControl('tree-crownLobes').value = String(p.crownLobes ?? crownDefaultsV9.crownLobes);
    numberControl('tree-crownDepth').value = String(p.crownDepth ?? crownDefaultsV9.crownDepth);
    numberControl('tree-crownGap').value = String(p.crownGap ?? crownDefaultsV9.crownGap);

    numberControl('tree-barkFibers').value = String(p.barkFibers ?? materialDefaultsV10.barkFibers);
    numberControl('tree-barkWeathering').value = String(p.barkWeathering ?? materialDefaultsV10.barkWeathering);
    numberControl('tree-leafTransmission').value = String(p.leafTransmission ?? materialDefaultsV10.leafTransmission);
    numberControl('tree-flowerTransmission').value = String(p.flowerTransmission ?? materialDefaultsV10.flowerTransmission);
    numberControl('tree-surfaceRoughness').value = String(p.surfaceRoughness ?? 0.68);

    hasCustomLeafColor = Boolean(p.leafColor);
    hasCustomBarkColor = Boolean(p.barkColor);
    hasCustomFlowerColor = Boolean(p.flowerColor);
    if (p.leafColor) leafColorInput.value = p.leafColor;
    if (p.barkColor) barkColorInput.value = p.barkColor;
    const effectiveFlowerHex =
      p.flowerColor ?? (p.ornamental ? ORNAMENTAL_DEFAULT_FLOWER_HEX[p.ornamental] : '#f5c400');
    flowerColorInput.value = effectiveFlowerHex;
    quickFlowerColorInput.value = effectiveFlowerHex;
    bloomFlowerColorInput.value = effectiveFlowerHex;

    const isFloweringActive =
      Boolean(p.ornamental) || (p.bloomStage !== undefined && p.bloomStage !== 'foliage' && p.bloomStage !== 'bare');
    quickFlowerCard.hidden = !isFloweringActive;

    const resetLabel = p.ornamental === 'manaca' ? 'Tricolor' : 'Natural';
    quickFlowerClearBtn.textContent = resetLabel;
    bloomFlowerClearBtn.textContent = resetLabel;
    appearanceFlowerClearBtn.textContent = resetLabel;

    const activeHexLower = effectiveFlowerHex.toLowerCase();
    for (const chip of form.querySelectorAll<HTMLButtonElement>('[data-swatch-group="flower"]')) {
      const isMatch = chip.dataset.swatchColor?.toLowerCase() === activeHexLower && (hasCustomFlowerColor || p.ornamental !== 'manaca');
      chip.classList.toggle('is-active', isMatch);
      chip.setAttribute('aria-pressed', String(isMatch));
    }

    styleControls.show(current.style, current.styleOptions);
    styleLabel.textContent = getTreeStyleDisplayLabel(current.style);
    activeSubtitle.textContent = `${getTreeModelTitle(current)} · ${getTreeStyleDisplayLabel(current.style)}`;

    const disabledStyles = new Set<string>();
    for (const style of treeStyles) {
      if (!supportsTreeStyle(version, style, p.form)) {
        disabledStyles.add(style);
      }
    }
    syncShaderPopoverSelection(current.style, disabledStyles);

    const activeModel = resolveCatalogModelId(current);
    for (const button of catalog.querySelectorAll<HTMLButtonElement>('[data-model]')) {
      const isSelected = button.dataset.model === activeModel;
      button.classList.toggle('is-active', isSelected);
      button.setAttribute('aria-pressed', String(isSelected));
    }

    syncSliders();
  }

  function readRecipe(): TreeRecipe {
    const version = Number(versionSelect.value) as TreeGeneratorVersion;
    const style = styleSelect.value as TreeStyle;
    const isShrubForm = formKindSelect.value === 'shrub';
    const ornamental = ornamentalSelect.value ? (ornamentalSelect.value as OrnamentalPreset) : undefined;
    const species = ornamental ? 'oak' : (speciesSelect.value as TreeSpecies);
    const height = Number(numberControl('tree-height').value);
    const maxTrunk = Number((height * 0.12).toFixed(2));
    const trunkRadius = Math.min(maxTrunk, Number(numberControl('tree-trunkRadius').value));

    const parameters: TreeParameters = {
      ...(version >= 3 && isShrubForm && style === 'faceted' ? { form: 'shrub' } : {}),
      species,
      season: seasonSelect.value as TreeSeason,
      age: ageSelect.value as TreeAge,
      health: healthSelect.value as TreeHealth,
      height,
      trunkRadius,
      curvature: Number(numberControl('tree-curvature').value),
      crownWidth: Number(numberControl('tree-crownWidth').value),
      density: Number(numberControl('tree-density').value),
      rootExposure: Number(numberControl('tree-rootExposure').value),
      ...(hasCustomLeafColor ? { leafColor: leafColorInput.value } : {}),
      ...(hasCustomBarkColor ? { barkColor: barkColorInput.value } : {}),
      ...(hasCustomFlowerColor ? { flowerColor: flowerColorInput.value } : {}),
      surfaceRoughness: Number(numberControl('tree-surfaceRoughness').value),
      ...(conditionSelect.value !== 'none' ? { condition: conditionSelect.value as EnvironmentalCondition } : {}),
      ...(leafShapeSelect.value !== 'default' ? { leafShape: leafShapeSelect.value as LeafShapePreset } : {}),
      ...(leafMarginSelect.value !== 'default' ? { leafMargin: leafMarginSelect.value as LeafMarginPreset } : {}),
      ...(Number(growthYearsInput.value) > 0 ? { growthYears: Math.round(Number(growthYearsInput.value)) } : {}),
      ...(budgetProfileSelect.value !== 'studio' ? { budgetProfile: budgetProfileSelect.value as TreeBudgetProfile } : {}),
    };

    if (version >= 4) {
      if (ornamental && !isShrubForm) parameters.ornamental = ornamental;
      parameters.bloomStage = bloomStageSelect.value as BloomStage;
      parameters.crownShape = crownShapeSelect.value as CrownShape;
      parameters.branchStart = Number(numberControl('tree-branchStart').value);
      parameters.branchSpread = Number(numberControl('tree-branchSpread').value);
      parameters.asymmetry = Number(numberControl('tree-asymmetry').value);
      parameters.leafDensity = Number(numberControl('tree-leafDensity').value);
      parameters.leafScale = Number(numberControl('tree-leafScale').value);
      parameters.flowerDensity = Number(numberControl('tree-flowerDensity').value);
      parameters.flowerScale = Number(numberControl('tree-flowerScale').value);
      parameters.barkRelief = Number(numberControl('tree-barkRelief').value);
      parameters.moss = Number(numberControl('tree-moss').value);
    }

    if (version >= 5) {
      const fm = flowerModelSelect.value as FlowerModel;
      parameters.flowerModel = fm === 'baked' && version < 6 ? 'hybrid' : fm;
      parameters.flowerDiameter = Number(numberControl('tree-flowerDiameter').value);
      parameters.flowersPerCluster = Math.round(Number(numberControl('tree-flowersPerCluster').value));
      parameters.clusterSpread = Number(numberControl('tree-clusterSpread').value);
      parameters.clusterDepth = Number(numberControl('tree-clusterDepth').value);
      parameters.bloomOpening = Number(numberControl('tree-bloomOpening').value);
      parameters.tubeRatio = Number(numberControl('tree-tubeRatio').value);
      parameters.petalRuffle = Number(numberControl('tree-petalRuffle').value);
      parameters.cardBend = Number(numberControl('tree-cardBend').value);
    }

    if (version >= 6) {
      parameters.corollaFraction = Number(numberControl('tree-corollaFraction').value);
    }

    if (version >= 7) {
      parameters.rootFlare = Number(numberControl('tree-rootFlare').value);
      parameters.rootCount = Math.round(Number(numberControl('tree-rootCount').value));
      parameters.woodTwist = Number(numberControl('tree-woodTwist').value);
      parameters.branchVariation = Number(numberControl('tree-branchVariation').value);
      parameters.barkScale = Number(numberControl('tree-barkScale').value);
      parameters.barkFissures = Number(numberControl('tree-barkFissures').value);
      parameters.lichen = Number(numberControl('tree-lichen').value);
    }

    if (version >= 8) {
      parameters.rootLength = Number(numberControl('tree-rootLength').value);
      parameters.junctionBlend = Number(numberControl('tree-junctionBlend').value);
      parameters.woodResolution = Math.round(Number(numberControl('tree-woodResolution').value));
    }

    if (version >= 9) {
      parameters.crownFill = Number(numberControl('tree-crownFill').value);
      parameters.crownLobes = Math.round(Number(numberControl('tree-crownLobes').value));
      parameters.crownDepth = Number(numberControl('tree-crownDepth').value);
      parameters.crownGap = Number(numberControl('tree-crownGap').value);
    }

    if (version >= 10) {
      parameters.barkFibers = Number(numberControl('tree-barkFibers').value);
      parameters.barkWeathering = Number(numberControl('tree-barkWeathering').value);
      parameters.leafTransmission = Number(numberControl('tree-leafTransmission').value);
      parameters.flowerTransmission = Number(numberControl('tree-flowerTransmission').value);
    }

    return parseTreeRecipe({
      generatorId: 'deciduous-tree',
      generatorVersion: style === 'faceted' ? version : 10,
      category: 'vegetation',
      style,
      styleOptions: styleControls.read(),
      seed: seedInput.value.trim() || 'PC-OAK-001',
      lod: Number(lodSelect.value) as 0 | 1 | 2,
      parameters,
    });
  }

  const profiler = registerGlobalStageProfiler();

  function canUpdateTreeAppearanceLive(previous: TreeRecipe, next: TreeRecipe): boolean {
    if (!asset || next.style !== 'faceted' || next.generatorVersion < 4) return false;
    if (!isAppearanceOnlyTreeChange(previous, next)) return false;
    let hasCorollaMesh = false;
    asset.group.traverse(object => {
      if (object instanceof Three.Mesh && object.name.toLowerCase().includes('corolla')) {
        hasCorollaMesh = true;
      }
    });
    if (hasCorollaMesh && previous.parameters.flowerColor !== next.parameters.flowerColor) {
      return false;
    }
    return true;
  }

  function createCurrentPacksTextureFactory(): VegetationTextureFactory | undefined {
    const barkPack = currentPacks.bark;
    const foliagePack = currentPacks.foliage;
    const flowerPack = currentPacks.flowers;
    if (!barkPack || !foliagePack || !flowerPack) return undefined;
    return (kind: VegetationTextureKind) => {
      switch (kind) {
        case 'bark':
          return barkPack.textures.albedo;
        case 'normal':
          return barkPack.textures.normal;
        case 'roughness':
          return barkPack.textures.roughness;
        case 'barkAo':
          return barkPack.textures.ao;
        case 'foliage':
          return foliagePack.textures.albedo;
        case 'foliageNormal':
          return foliagePack.textures.normal;
        case 'foliageRoughness':
          return foliagePack.textures.roughness;
        case 'foliageAo':
          return foliagePack.textures.ao;
        case 'flowers':
          return flowerPack.textures.albedo;
        case 'flowerNormal':
          return flowerPack.textures.normal;
        case 'flowerRoughness':
          return flowerPack.textures.roughness;
        case 'flowerAo':
          return flowerPack.textures.ao;
      }
    };
  }

  function syncDebugOverlays(reframeLod = false, notifyLodSummary = false): void {
    if (!asset) {
      viewport.setColliderOverlay(null, false);
      viewport.setRigOverlay(null, false);
      viewport.setLodComparisonGroups(null, false);
      return;
    }

    if (collidersVisible) {
      const { effectiveRecipe } = resolveEffectiveTreeRecipe(recipe);
      const capsules = generateCapsuleCollidersFromGraph(adaptTreeRecipeToPlantGraph(effectiveRecipe));
      viewport.setColliderOverlay(capsules, true);
    } else {
      viewport.setColliderOverlay(null, false);
    }

    if (rigVisible) {
      const preview = buildTreeRigPreviewData(recipe, asset.metadata.dimensions[1]);
      viewport.setRigOverlay(preview, true);
    } else {
      viewport.setRigOverlay(null, false);
    }

    if (compareAbActive) {
      const plan = buildCompareAbPlan(recipe, compareAbMode, compareAbSeed);
      activeCompareAbPlan = plan;
      const footprint = Math.max(asset.metadata.dimensions[0], asset.metadata.dimensions[2]);
      const spacing = Math.max(3.8, footprint * 1.24);
      const companionSlots = plan.slots.slice(1);
      const entries = companionSlots.map(slot => {
        const builtComp = buildProceduralTextureFactory(slot.recipe, overrides.getResolution());
        const compAsset = generateDeciduousTree(slot.recipe, builtComp.factory);
        overrides.applyToGroup(compAsset.group, builtComp.packs);
        return {
          group: compAsset.group,
          offsetX: slot.offsetIndex * spacing,
          dispose: () => {
            compAsset.dispose();
            for (const pack of Object.values(builtComp.packs)) pack?.dispose();
          },
        };
      });

      viewport.setLodComparisonGroups(entries, reframeLod);
      syncCompareAbUi(plan);
      if (notifyLodSummary) {
        setNatureStatus(
          status,
          `Comparador A/B (${plan.modeLabel}): ${plan.slots.map(s => s.label).join(' · ')}`,
        );
      }
    } else if (compareLodActive) {
      activeCompareAbPlan = null;
      compareAbBar.hidden = true;
      const factory = createCurrentPacksTextureFactory();
      const footprint = Math.max(asset.metadata.dimensions[0], asset.metadata.dimensions[2]);
      const spacing = Math.max(3.6, footprint * 1.18);
      const companionLods = ([0, 1, 2] as const).filter(lod => lod !== recipe.lod);
      const triByLod: Record<0 | 1 | 2, number> = { 0: 0, 1: 0, 2: 0 };
      triByLod[recipe.lod] = Math.round(asset.triangles);

      const entries = companionLods.map((lod, index) => {
        const compRecipe = parseTreeRecipe({ ...recipe, lod });
        const compAsset = generateDeciduousTree(compRecipe, factory);
        overrides.applyToGroup(compAsset.group, currentPacks);
        triByLod[lod] = Math.round(compAsset.triangles);
        return {
          group: compAsset.group,
          offsetX: (index + 1) * spacing,
          dispose: () => compAsset.dispose(),
        };
      });

      viewport.setLodComparisonGroups(entries, reframeLod);
      if (notifyLodSummary) {
        const base = Math.max(1, triByLod[0]);
        const drop1 = Math.max(0, Math.round((1 - triByLod[1] / base) * 100));
        const drop2 = Math.max(0, Math.round((1 - triByLod[2] / base) * 100));
        setNatureStatus(
          status,
          `Comparando LOD 0 (${triByLod[0].toLocaleString('pt-BR')} tris) · LOD 1 (${triByLod[1].toLocaleString('pt-BR')}, -${drop1}%) · LOD 2 (${triByLod[2].toLocaleString('pt-BR')}, -${drop2}%)`,
        );
      }
    } else {
      activeCompareAbPlan = null;
      compareAbBar.hidden = true;
      viewport.setLodComparisonGroups(null, reframeLod);
    }
  }

  function syncCuratedGalleryUi(): void {
    for (const btn of recipeGalleryEl.querySelectorAll<HTMLButtonElement>('[data-curated-recipe]')) {
      const active = btn.dataset.curatedRecipe === activeCuratedRecipeId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  function syncCompareAbUi(plan: TreeCompareAbPlan): void {
    compareAbBar.hidden = !compareAbActive;
    compareAbRerollBtn.hidden = plan.mode !== 'seed';
    for (const btn of compareAbBar.querySelectorAll<HTMLButtonElement>('[data-compare-mode]')) {
      btn.classList.toggle('is-active', btn.dataset.compareMode === plan.mode);
    }
    compareAbSlotsEl.innerHTML = plan.slots
      .map(slot => {
        if (slot.isPrimary) {
          return `<span class="compare-ab-chip is-primary"><strong>${slot.label}</strong></span>`;
        }
        return (
          `<button type="button" class="compare-ab-chip is-adoptable" data-adopt-slot="${slot.id}" title="Adotar esta variação como árvore ativa">`
          + `<span>${slot.label}</span>`
          + `<em>Adotar</em>`
          + `</button>`
        );
      })
      .join('');
  }

  function render(target: TreeRecipe, preserveCamera = false, pushHistory = true): void {
    try {
      const scenario = `tree:${target.parameters.ornamental ?? target.parameters.species}:lod${target.lod}:${target.style}`;
      const validated = profiler.measure(scenario, 'validate', () => parseTreeRecipe(target));

      // FG-039: Update organ colors, leaf outline/margin, and roughness without rebuilding geometry.
      if (asset && canUpdateTreeAppearanceLive(recipe, validated)) {
        const liveAsset = asset;
        profiler.measure(scenario, 'appearance-only', () => {
          const built = buildProceduralTextureFactory(validated, overrides.getResolution());
          const roughness = validated.parameters.surfaceRoughness;
          const roughnessBySlot = roughness !== undefined
            ? { bark: roughness, foliage: roughness, flowers: roughness }
            : undefined;
          const applied = overrides.refreshProceduralMaterialsLive(liveAsset.group, built.packs, roughnessBySlot);
          if (applied) {
            disposeCurrentPacks();
            currentBundle = built.bundle;
            currentPacks = built.packs;
            recipe = validated;
            syncForm(recipe);
            renderMaterialLauncherThumbs();
            if (compareLodActive || compareAbActive) syncDebugOverlays(false, false);
            if (materialStudio.isOpen()) materialStudio.refresh();
            viewport.redraw();
            if (pushHistory) history.push(recipe);
            workspace.updateHistoryButtons(history.canUndo(), history.canRedo());
          } else {
            for (const pack of Object.values(built.packs)) pack?.dispose();
          }
        });
        return;
      }

      const built = profiler.measure(scenario, 'materials', () =>
        buildProceduralTextureFactory(validated, overrides.getResolution()),
      );
      const next = profiler.measure(scenario, 'geometry', () =>
        generateDeciduousTree(validated, built.factory),
      );

      disposeCurrentPacks();
      currentBundle = built.bundle;
      currentPacks = built.packs;

      overrides.applyToGroup(next.group, currentPacks);

      recipe = validated;
      asset = next;
      viewport.setAsset(next, preserveCamera);
      syncDebugOverlays(false, false);
      syncForm(recipe);
      renderMaterialLauncherThumbs();
      if (materialStudio.isOpen()) materialStudio.refresh();

      if (pushHistory) history.push(recipe);
      workspace.updateHistoryButtons(history.canUndo(), history.canRedo());
    } catch (error) {
      setNatureStatus(status, error instanceof Error ? error.message : 'Parâmetros inválidos.', true);
    }
  }

  const live = bindLiveVegetation(
    form,
    () => {
      try {
        render(readRecipe(), true, true);
      } catch (error) {
        setNatureStatus(status, error instanceof Error ? error.message : 'Parâmetros inválidos.', true);
      }
    },
    target => target.id.startsWith('tree-wind-') || target.id === 'tree-canopy-opacity',
  );

  // Wind controls & quick presets update live without rebuilding geometry
  const windPresetsBar = requireControl<HTMLElement>('tree-wind-presets');
  function syncWindPresetButtons(currentStrength: number): void {
    for (const btn of windPresetsBar.querySelectorAll<HTMLButtonElement>('[data-wind-preset]')) {
      const presetVal = Number(btn.dataset.windPreset);
      const isMatch = Math.abs(presetVal - currentStrength) < 0.08;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    }
  }
  windPresetsBar.addEventListener('click', event => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-wind-preset]');
    if (!btn?.dataset.windPreset) return;
    numberControl('tree-wind-strength').value = btn.dataset.windPreset;
    if (btn.dataset.windSpeed) numberControl('tree-wind-speed').value = btn.dataset.windSpeed;
    syncSliders();
    applyWindFromControls();
    syncWindPresetButtons(Number(btn.dataset.windPreset));
  });
  for (const id of ['tree-wind-strength', 'tree-wind-speed', 'tree-wind-direction']) {
    const input = numberControl(id);
    const onWindInput = () => {
      applyWindFromControls();
      syncWindPresetButtons(Number(numberControl('tree-wind-strength').value));
    };
    input.addEventListener('input', onWindInput);
    input.addEventListener('change', onWindInput);
  }

  // Smooth radix-sorted canopy opacity updates live without rebuilding geometry
  const applyCanopyOpacity = () => {
    const opacity = Number(canopyOpacityInput.value);
    canopyOpacityVal.textContent = `${Math.round(opacity * 100)}%`;
    viewport.setCanopyOpacity(opacity);
  };
  canopyOpacityInput.addEventListener('input', applyCanopyOpacity);
  canopyOpacityInput.addEventListener('change', applyCanopyOpacity);

  growthYearsInput.addEventListener('input', () => {
    const years = Math.round(Number(growthYearsInput.value));
    growthYearsStageLabel.textContent =
      years > 0 ? `${years} anos · ${simulateTreeGrowth({ ageYears: years }).stage}` : 'Preset';
  });

  // Color pickers & botanical swatches
  function syncAllFlowerColorInputs(hex: string): void {
    flowerColorInput.value = hex;
    quickFlowerColorInput.value = hex;
    bloomFlowerColorInput.value = hex;
  }

  function resetFlowerColorToDefault(): void {
    hasCustomFlowerColor = false;
    render(readRecipe(), true, true);
  }

  leafColorInput.addEventListener('input', () => {
    hasCustomLeafColor = true;
  });
  barkColorInput.addEventListener('input', () => {
    hasCustomBarkColor = true;
  });
  for (const input of [flowerColorInput, quickFlowerColorInput, bloomFlowerColorInput]) {
    input.addEventListener('input', () => {
      hasCustomFlowerColor = true;
      syncAllFlowerColorInputs(input.value);
    });
  }

  requireControl<HTMLButtonElement>('tree-leaf-color-clear').addEventListener('click', () => {
    hasCustomLeafColor = false;
    render(readRecipe(), true, true);
  });
  requireControl<HTMLButtonElement>('tree-bark-color-clear').addEventListener('click', () => {
    hasCustomBarkColor = false;
    render(readRecipe(), true, true);
  });
  appearanceFlowerClearBtn.addEventListener('click', resetFlowerColorToDefault);
  quickFlowerClearBtn.addEventListener('click', resetFlowerColorToDefault);
  bloomFlowerClearBtn.addEventListener('click', resetFlowerColorToDefault);

  form.addEventListener('click', event => {
    const paletteBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-botanical-palette]');
    if (paletteBtn?.dataset.botanicalPalette) {
      const palette = findBotanicalPalette(paletteBtn.dataset.botanicalPalette);
      if (!palette) return;
      hasCustomLeafColor = true;
      hasCustomBarkColor = true;
      hasCustomFlowerColor = true;
      leafColorInput.value = palette.leafColor;
      barkColorInput.value = palette.barkColor;
      syncAllFlowerColorInputs(palette.flowerColor);
      numberControl('tree-surfaceRoughness').value = String(palette.surfaceRoughness);
      render(applyPaletteToTreeRecipe(recipe, palette), true, true);
      setNatureStatus(status, `Paleta "${palette.name}" aplicada sem reconstruir a estrutura.`);
      return;
    }

    const swatch = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-swatch-group]');
    if (!swatch) return;
    const hex = swatch.dataset.swatchColor!;
    const group = swatch.dataset.swatchGroup;
    if (group === 'leaf') {
      hasCustomLeafColor = true;
      leafColorInput.value = hex;
    } else if (group === 'bark') {
      hasCustomBarkColor = true;
      barkColorInput.value = hex;
    } else if (group === 'flower') {
      hasCustomFlowerColor = true;
      syncAllFlowerColorInputs(hex);
    }
    render(readRecipe(), true, true);
  });

  // Catalog family filter (toggles grouped family sections)
  const catalogFilters = requireControl<HTMLElement>('tree-catalog-filters');
  catalogFilters.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-catalog-filter]');
    const family = button?.dataset.catalogFilter;
    if (!family) return;
    for (const chip of catalogFilters.querySelectorAll<HTMLButtonElement>('[data-catalog-filter]')) {
      const isSelected = chip.dataset.catalogFilter === family;
      chip.classList.toggle('is-active', isSelected);
      chip.setAttribute('aria-pressed', String(isSelected));
    }
    for (const section of catalog.querySelectorAll<HTMLElement>('.catalog-section[data-section-family]')) {
      section.hidden = family !== 'all' && section.dataset.sectionFamily !== family;
    }
  });

  // Model catalog switcher
  catalog.addEventListener('click', event => {
    const fruitPropBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-fruit-prop]');
    if (fruitPropBtn?.dataset.fruitProp) {
      window.location.assign(`?props=fruits&model=${encodeURIComponent(fruitPropBtn.dataset.fruitProp)}`);
      return;
    }
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-model]');
    const selection = button?.dataset.model;
    if (!selection) return;
    const ornamental = ornamentalPresets.find(id => id === selection);
    const species = ornamental ? 'oak' : (selection as TreeSpecies);
    const preset = treePresets[species];
    if (!preset) return;
    activeCuratedRecipeId = null;
    syncCuratedGalleryUi();
    hasCustomLeafColor = false;
    hasCustomBarkColor = false;
    hasCustomFlowerColor = false;
    const targetVersion = (
      recipe.style === 'faceted' ? (ornamental ? Math.max(4, recipe.generatorVersion) : recipe.generatorVersion) : 10
    ) as TreeGeneratorVersion;
    if (orchardMode && isOrchardQuerySpecies(selection)) {
      window.history.replaceState(null, '', `?props=fruits&orchard=${encodeURIComponent(selection)}`);
    }
    render(
      parseTreeRecipe({
        ...createTreeRecipe(species, recipe.seed),
        style: recipe.style,
        styleOptions: recipe.style === 'faceted' ? undefined : recipe.styleOptions,
        generatorVersion: targetVersion,
        parameters: ornamental
          ? createOrnamentalPresetParameters(ornamental, targetVersion)
          : createSpeciesPresetParameters(species, targetVersion),
      }),
      false,
      true,
    );
  });

  // Seed dice button
  requireControl<HTMLButtonElement>('tree-seed-dice').addEventListener('click', () => {
    const prefix = (recipe.parameters.ornamental ?? recipe.parameters.species).replace(/[^a-z]/gi, '').slice(0, 4).toUpperCase() || 'TREE';
    seedInput.value = generateNatureSeed(prefix);
    render(readRecipe(), true, true);
  });

  // Randomize respecting locked parameters
  requireControl<HTMLButtonElement>('tree-randomize').addEventListener('click', () => {
    const pick = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;
    const rand = (min: number, max: number, decimals = 2) =>
      Number((min + Math.random() * (max - min)).toFixed(decimals));

    const p = { ...recipe.parameters };
    const nextHeight = locks.isLocked('height') ? p.height : rand(3.8, 7.6, 1);
    const nextTrunk = locks.isLocked('trunkRadius') ? Math.min(p.trunkRadius, Number((nextHeight * 0.11).toFixed(2))) : rand(0.18, Math.min(0.45, nextHeight * 0.08), 2);
    const seedPrefix = (p.ornamental ?? p.species).replace(/[^a-z]/gi, '').slice(0, 4).toUpperCase() || 'TREE';
    const nextRecipe: TreeRecipe = {
      ...recipe,
      seed: generateNatureSeed(seedPrefix),
      parameters: {
        ...p,
        height: nextHeight,
        trunkRadius: nextTrunk,
        curvature: locks.isLocked('curvature') ? p.curvature : rand(0.1, 0.55, 2),
        crownWidth: locks.isLocked('crownWidth') ? p.crownWidth : rand(0.75, 1.32, 2),
        density: locks.isLocked('density') ? p.density : rand(0.65, 1, 2),
        rootExposure: locks.isLocked('rootExposure') ? p.rootExposure : rand(0.25, 0.85, 2),
        ...(recipe.generatorVersion >= 4
          ? {
              crownShape: pick(crownShapes),
              asymmetry: locks.isLocked('asymmetry') ? p.asymmetry : rand(0.15, 0.65, 2),
              branchSpread: locks.isLocked('branchSpread') ? p.branchSpread : rand(0.8, 1.28, 2),
              leafScale: locks.isLocked('leafScale') ? p.leafScale : rand(0.82, 1.25, 2),
              moss: locks.isLocked('moss') ? p.moss : rand(0, 0.45, 2),
            }
          : {}),
        ...(recipe.generatorVersion >= 7
          ? {
              barkFissures: locks.isLocked('barkFissures') ? p.barkFissures : rand(0.45, 0.95, 2),
              lichen: locks.isLocked('lichen') ? p.lichen : rand(0, 0.4, 2),
            }
          : {}),
        ...(recipe.generatorVersion >= 9
          ? {
              crownLobes: locks.isLocked('crownLobes') ? p.crownLobes : Math.round(rand(3, 8, 0)),
              crownFill: locks.isLocked('crownFill') ? p.crownFill : rand(0.45, 0.92, 2),
            }
          : {}),
      },
    };
    render(nextRecipe, true, true);
  });

  // Reset button in inspector header
  requireControl<HTMLButtonElement>('tree-reset').addEventListener('click', () => {
    hasCustomLeafColor = false;
    hasCustomBarkColor = false;
    hasCustomFlowerColor = false;
    overrides.resetAll();
    locks.clear();
    for (const btn of form.querySelectorAll<HTMLButtonElement>('.param-lock-btn.is-locked')) {
      btn.classList.remove('is-locked');
      btn.setAttribute('aria-pressed', 'false');
      const icon = btn.querySelector('i');
      if (icon) icon.className = 'ph-bold ph-lock-simple-open';
    }
    const resetSpecies = orchardMode ? recipe.parameters.species : 'oak';
    const base = orchardMode
      ? parseTreeRecipe({
          ...createTreeRecipe(resetSpecies, `PC-${resetSpecies.slice(0, 4).toUpperCase()}-001`),
          generatorVersion: 10,
          parameters: createSpeciesPresetParameters(resetSpecies, 10),
        })
      : createTreeRecipe('oak', 'PC-OAK-001');
    render(base, false, true);
    setNatureStatus(status, 'Parâmetros e materiais restaurados.');
  });

  // Focus, camera & debug overlay tools
  bindNatureCameraTools(viewport);
  requireControl<HTMLButtonElement>('tree-focus-flowers').addEventListener('click', () => {
    if (!viewport.focusFlowers()) {
      setNatureStatus(status, 'Selecione uma árvore florida ou ative floração para focar os cachos.');
    }
  });
  requireControl<HTMLButtonElement>('tree-focus-wood').addEventListener('click', () => viewport.focusWood());
  debugCollidersBtn.addEventListener('click', () => {
    collidersVisible = !collidersVisible;
    debugCollidersBtn.setAttribute('aria-pressed', String(collidersVisible));
    syncDebugOverlays(false, false);
    if (collidersVisible) {
      const { effectiveRecipe } = resolveEffectiveTreeRecipe(recipe);
      const count = generateCapsuleCollidersFromGraph(adaptTreeRecipeToPlantGraph(effectiveRecipe)).length;
      setNatureStatus(status, `Overlay de física ativo (${count} cápsulas de colisão).`);
    } else {
      setNatureStatus(status, 'Overlay de cápsulas de colisão ocultado.');
    }
  });
  debugRigBtn.addEventListener('click', () => {
    rigVisible = !rigVisible;
    debugRigBtn.setAttribute('aria-pressed', String(rigVisible));
    syncDebugOverlays(false, false);
    if (rigVisible && asset) {
      const preview = buildTreeRigPreviewData(recipe, asset.metadata.dimensions[1]);
      setNatureStatus(status, `Esqueleto 3D visível (${preview.joints.length} ossos · tronco + ramos).`);
    } else {
      setNatureStatus(status, 'Esqueleto 3D ocultado.');
    }
  });
  compareLodBtn.addEventListener('click', () => {
    compareLodActive = !compareLodActive;
    compareLodBtn.setAttribute('aria-pressed', String(compareLodActive));
    if (compareLodActive && compareAbActive) {
      compareAbActive = false;
      compareAbBtn.setAttribute('aria-pressed', 'false');
    }
    syncDebugOverlays(true, compareLodActive);
    if (!compareLodActive) {
      setNatureStatus(status, 'Comparador multi-LOD desativado.');
    }
  });
  compareAbBtn.addEventListener('click', () => {
    compareAbActive = !compareAbActive;
    compareAbBtn.setAttribute('aria-pressed', String(compareAbActive));
    if (compareAbActive) {
      if (compareLodActive) {
        compareLodActive = false;
        compareLodBtn.setAttribute('aria-pressed', 'false');
      }
      compareAbSeed = deriveCompareSeed(recipe.seed, compareAbSeedVariant);
    }
    syncDebugOverlays(true, compareAbActive);
    if (!compareAbActive) {
      setNatureStatus(status, 'Comparador A/B desativado.');
    }
  });
  compareAbBar.addEventListener('click', event => {
    const modeBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-compare-mode]');
    if (modeBtn) {
      const nextMode = modeBtn.dataset.compareMode as TreeCompareAbMode | undefined;
      if (nextMode && nextMode !== compareAbMode) {
        compareAbMode = nextMode;
        syncDebugOverlays(true, true);
      }
      return;
    }
    const adoptBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-adopt-slot]');
    if (adoptBtn && activeCompareAbPlan) {
      const slot = activeCompareAbPlan.slots.find(entry => entry.id === adoptBtn.dataset.adoptSlot);
      if (slot && slot.canAdopt) {
        const adopted = parseTreeRecipe({ ...slot.recipe, lod: recipe.lod });
        activeCuratedRecipeId = null;
        syncCuratedGalleryUi();
        compareAbSeedVariant += 1;
        compareAbSeed = deriveCompareSeed(adopted.seed, compareAbSeedVariant);
        render(adopted, true, true);
        setNatureStatus(status, `Variação adotada: ${slot.label}.`);
      }
    }
  });
  compareAbRerollBtn.addEventListener('click', () => {
    compareAbSeedVariant += 1;
    compareAbSeed = deriveCompareSeed(recipe.seed, compareAbSeedVariant);
    syncDebugOverlays(false, true);
  });
  compareAbCloseBtn.addEventListener('click', () => {
    compareAbActive = false;
    compareAbBtn.setAttribute('aria-pressed', 'false');
    syncDebugOverlays(true, false);
    setNatureStatus(status, 'Comparador A/B desativado.');
  });
  recipeGalleryEl.addEventListener('click', event => {
    const card = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-curated-recipe]');
    if (!card?.dataset.curatedRecipe) return;
    const entry = findCuratedTreeRecipe(card.dataset.curatedRecipe);
    if (!entry) return;
    activeCuratedRecipeId = entry.id;
    hasCustomLeafColor = false;
    hasCustomBarkColor = false;
    hasCustomFlowerColor = false;
    const nextRecipe = entry.buildRecipe();
    compareAbSeed = deriveCompareSeed(nextRecipe.seed, compareAbSeedVariant);
    render(nextRecipe, false, true);
    syncCuratedGalleryUi();
    setNatureStatus(status, `Receita pronta carregada: ${entry.name}.`);
  });
  syncCuratedGalleryUi();

  // Material studio triggers
  requireControl<HTMLButtonElement>('tree-open-material-studio').addEventListener('click', () => materialStudio.open());
  requireControl<HTMLButtonElement>('tree-quick-zip').addEventListener('click', () => void downloadAllMaterialsZip());
  requireControl<HTMLButtonElement>('tree-download-all-materials').addEventListener('click', () => void downloadAllMaterialsZip());

  // Exports & file import
  bindNatureExports({
    prefix: 'tree',
    title: 'Árvore',
    getAsset: () => asset,
    getRecipe: () => recipe,
    beforeExport: () => live.flush(),
    onStatus: (message, isError) => setNatureStatus(status, message, isError),
  });
  const riggedGlbBtn = requireControl<HTMLButtonElement>('tree-glb-rigged');
  riggedGlbBtn.addEventListener('click', async () => {
    live.flush();
    if (!asset) {
      setNatureStatus(status, 'Gere uma árvore antes de exportar.', true);
      return;
    }
    riggedGlbBtn.disabled = true;
    riggedGlbBtn.setAttribute('aria-busy', 'true');
    setNatureStatus(status, 'Montando esqueleto 3D e loop de vento (.glb)…');
    let rig: ReturnType<typeof buildRiggedTreeWithWindAnimation> | undefined;
    try {
      asset.setWind(0, 0, 0);
      rig = buildRiggedTreeWithWindAnimation(asset.group, recipe, {
        durationSeconds: 4.0,
        windStrength: Math.max(0.45, Number(numberControl('tree-wind-strength').value) || 0.85),
      });
      const { effectiveRecipe } = resolveEffectiveTreeRecipe(recipe);
      const colliders = generateCapsuleCollidersFromGraph(adaptTreeRecipeToPlantGraph(effectiveRecipe));
      const { serializeGlb } = await import('../../export/asset-glb');
      const glbBuffer = await serializeGlb(rig.group, { animations: rig.animations, colliders });
      const slug = recipe.parameters.ornamental ?? recipe.parameters.species;
      downloadFile(glbBuffer, 'model/gltf-binary', `flora-gen-${slug}-rigged-wind.glb`);
      setNatureStatus(status, `GLB rigado (${rig.boneCount} ossos + ${colliders.length} cápsulas + WindSwayLoop) exportado.`);
    } catch (error) {
      setNatureStatus(status, error instanceof Error ? error.message : 'Falha ao exportar GLB rigado.', true);
    } finally {
      rig?.dispose();
      riggedGlbBtn.disabled = false;
      riggedGlbBtn.removeAttribute('aria-busy');
    }
  });
  const lodBundleBtn = requireControl<HTMLButtonElement>('tree-lod-bundle');
  lodBundleBtn.addEventListener('click', async () => {
    live.flush();
    lodBundleBtn.disabled = true;
    lodBundleBtn.setAttribute('aria-busy', 'true');
    setNatureStatus(status, 'Preparando pacote Multi-LOD 0 / 1 / 2 (.zip)…');
    try {
      const { buildTreeMultiLodBundleZip } = await import('../../export/multi-lod-bundle');
      const result = await buildTreeMultiLodBundleZip(recipe, {
        textureFactory: createCurrentPacksTextureFactory(),
        onMeshGroupCreated: group => overrides.applyToGroup(group, currentPacks),
        onProgress: lod => setNatureStatus(status, `Empacotando LOD ${lod} (.glb)…`),
      });
      downloadBlob(
        result.filename,
        new Blob([result.zipBytes.buffer as ArrayBuffer], { type: 'application/zip' }),
      );
      setNatureStatus(
        status,
        `Pacote Multi-LOD salvo (LOD0: ${result.lodTriangles[0].toLocaleString('pt-BR')} · LOD1: ${result.lodTriangles[1].toLocaleString('pt-BR')} · LOD2: ${result.lodTriangles[2].toLocaleString('pt-BR')} tris + ${result.capsuleCount} cápsulas).`,
      );
    } catch (error) {
      setNatureStatus(status, error instanceof Error ? error.message : 'Falha ao gerar pacote Multi-LOD.', true);
    } finally {
      lodBundleBtn.disabled = false;
      lodBundleBtn.removeAttribute('aria-busy');
    }
  });
  bindRecipeImport(
    requireControl<HTMLInputElement>('tree-import'),
    migrateAndParseTreeRecipe,
    imported => {
      render(imported.recipe, false, true);
      setNatureStatus(status, formatMigrationStatus(imported));
    },
    message => setNatureStatus(status, message, true),
  );

  // Fast staggered 3D preset thumbnails (at LOD 2 + 256px textures so they never block startup)
  const treeThumbTasks = [...catalog.querySelectorAll<HTMLButtonElement>('[data-model]')].map(button => {
    const modelKey = button.dataset.model!;
    const ornamental = ornamentalPresets.find(id => id === modelKey);
    const species = ornamental ? 'oak' : (modelKey as TreeSpecies);
    const previewRecipe: TreeRecipe = {
      ...createTreeRecipe(species, `THUMB-${modelKey}`),
      generatorVersion: 10,
      lod: 2,
      parameters: ornamental
        ? createOrnamentalPresetParameters(ornamental, 10)
        : createSpeciesPresetParameters(species, 10),
    };
    return {
      key: `tree:v5:${modelKey}`,
      button,
      generate: () => {
        const built = buildProceduralTextureFactory(previewRecipe, 256);
        const generated = generateDeciduousTree(previewRecipe, built.factory);
        return {
          group: generated.group,
          dispose() {
            generated.dispose();
            for (const pack of Object.values(built.packs)) pack?.dispose();
          },
        };
      },
    };
  });

  const fruitPropThumbTasks = [...catalog.querySelectorAll<HTMLButtonElement>('[data-fruit-prop]')].map(button => {
    const variant = button.dataset.fruitProp as FruitVariant;
    return {
      key: `prop:v14:fruits:${variant}`,
      button,
      generate: () => {
        const previewRecipe = createNaturePropRecipe(variant);
        previewRecipe.lod = 1;
        const bundle = createNaturePropTextureBundle(previewRecipe, ['surface', 'foliage', 'petals', 'soil'], 512);
        const previewAsset = createNaturePropAsset(previewRecipe, slot => bundle.getTextureSet(slot));
        return {
          group: previewAsset.group,
          dispose() {
            previewAsset.dispose();
            bundle.dispose();
          },
        };
      },
    };
  });

  const disposeThumbnails = bindPresetThumbnails([...treeThumbTasks, ...fruitPropThumbTasks]);

  // Keep unused constants referenced cleanly for TypeScript strict mode
  void bloomStages;
  void treeAges;
  void treeHealthStates;
  void treeSeasons;
  void flowerModels;

  window.addEventListener(
    'pagehide',
    event => {
      if (!event.persisted) {
        disposeThumbnails();
        disposeCurrentPacks();
        overrides.dispose();
        materialStudio.dispose();
        archiveModal.dispose();
        viewport.dispose();
      }
    },
    { once: true },
  );

  render(recipe, false, false);
  history.reset(recipe);
  workspace.updateHistoryButtons(false, false);
}

export function startTreeLab(options?: TreeLabStartOptions): void {
  mountTreeLab(document.body, options);
}
