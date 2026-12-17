import {
  isAssetLod,
  isBoundedNumber,
  isOption,
  isRecord,
  isValidSeed,
} from './contract';
import type { AssetLod } from './contract';
import {
  getCategoryForVariant,
  naturePropVariants,
} from './nature-prop';
import type { NaturePropVariant } from './nature-prop';
import { createAssetRandom } from './seed';
import { shrubTypes } from './shrub';
import type { ShrubType } from './shrub';
import { environmentalConditions, ornamentalPresets, treeSpecies } from './tree';
import type { EnvironmentalCondition, OrnamentalPreset, TreeSpecies } from './tree';

export const biomePresets = [
  'flower-garden',
  'vegetable-farm',
  'fruit-orchard',
  'mixed-forest',
] as const;

export const groundThemes = [
  'garden-meadow',
  'cultivated-beds',
  'orchard-grass',
  'forest-moss',
] as const;

export const mapStyles = ['stylized', 'cartoon'] as const;

export type BiomePresetId = typeof biomePresets[number];
export type GroundTheme = typeof groundThemes[number];
export type MapStyle = typeof mapStyles[number];

export const MAX_MAP_PLACEMENTS = 48;
export const MAP_COORD_LIMIT = 20;

export type MapAssetRef =
  | {
      readonly kind: 'tree';
      readonly species: TreeSpecies;
      readonly ornamental?: OrnamentalPreset;
    }
  | {
      readonly kind: 'shrub';
      readonly shrubType: ShrubType;
    }
  | {
      readonly kind: 'prop';
      readonly variant: NaturePropVariant;
      readonly subType?: string;
    };

export interface MapPlacement {
  readonly id: number;
  readonly asset: MapAssetRef;
  readonly label: string;
  readonly x: number;
  readonly z: number;
  readonly rotation: number;
  readonly scale: number;
  readonly seed: string;
}

export interface MapCompositionRecipe {
  readonly schema: 'flora-gen-map';
  readonly version: 1;
  readonly preset: BiomePresetId;
  readonly style: MapStyle;
  readonly lod: AssetLod;
  readonly seed: string;
  readonly plotRadius: number;
  readonly density: number;
  readonly showGround: boolean;
  readonly groundTheme: GroundTheme;
  readonly environmentCondition?: EnvironmentalCondition;
  readonly forestAgeYears?: number;
  readonly selectedId: number;
  readonly placements: readonly MapPlacement[];
}

export interface BiomePresetMeta {
  readonly id: BiomePresetId;
  readonly name: string;
  readonly shortName: string;
  readonly subtitle: string;
  readonly defaultGround: GroundTheme;
  readonly defaultRadius: number;
  readonly seedPrefix: string;
  readonly accentColors: readonly [string, string, string];
}

export const BIOME_PRESET_META: Record<BiomePresetId, BiomePresetMeta> = {
  'flower-garden': {
    id: 'flower-garden',
    name: 'Jardim Florido',
    shortName: 'Jardim',
    subtitle: 'Bordaduras e maciços multiespécies com flores, folhagens ornamentais e arbustos floridos',
    defaultGround: 'garden-meadow',
    defaultRadius: 6.5,
    seedPrefix: 'MAP-JARDIM',
    accentColors: ['#4d8c40', '#e5548c', '#f5c23b'],
  },
  'vegetable-farm': {
    id: 'vegetable-farm',
    name: 'Horta e Lavoura',
    shortName: 'Horta',
    subtitle: 'Canteiros cultivados e fileiras consorciadas de verduras, legumes, raízes e ervas',
    defaultGround: 'cultivated-beds',
    defaultRadius: 6.8,
    seedPrefix: 'MAP-HORTA',
    accentColors: ['#6e4f35', '#4c8e38', '#d94836'],
  },
  'fruit-orchard': {
    id: 'fruit-orchard',
    name: 'Pomar Composto',
    shortName: 'Pomar',
    subtitle: 'Grupos harmônicos de árvores frutíferas, parreiras, bananeiras e sub-bosque produtivo',
    defaultGround: 'orchard-grass',
    defaultRadius: 9.2,
    seedPrefix: 'MAP-POMAR',
    accentColors: ['#4b7f36', '#f28c28', '#d93848'],
  },
  'mixed-forest': {
    id: 'mixed-forest',
    name: 'Floresta Multi-espécies',
    shortName: 'Floresta',
    subtitle: 'Clareira estratificada com árvores, arbustos, samambaias, cogumelos, troncos e serapilheira',
    defaultGround: 'forest-moss',
    defaultRadius: 10.5,
    seedPrefix: 'MAP-FLORESTA',
    accentColors: ['#2e5c34', '#5c7f3b', '#7b583d'],
  },
};

export type MapPaletteCategory =
  | 'trees'
  | 'shrubs'
  | 'flowers'
  | 'grasses'
  | 'wild-flora'
  | 'vegetables'
  | 'fruits'
  | 'herbs'
  | 'vines'
  | 'produce';

export interface MapPaletteItem {
  readonly id: string;
  readonly category: MapPaletteCategory;
  readonly label: string;
  readonly asset: MapAssetRef;
  readonly defaultScale: number;
  readonly footprintRadius: number;
  readonly swatch: string;
}

export const MAP_PALETTE_CATEGORIES: readonly [MapPaletteCategory, string][] = [
  ['trees', 'Árvores'],
  ['shrubs', 'Arbustos'],
  ['flowers', 'Flores'],
  ['grasses', 'Gramíneas'],
  ['wild-flora', 'Silvestre'],
  ['vegetables', 'Verduras'],
  ['fruits', 'Frutas'],
  ['herbs', 'Ervas'],
  ['vines', 'Trepadeiras'],
  ['produce', 'Frutos Soltos'],
];

export const MAP_PALETTE_ITEMS: readonly MapPaletteItem[] = [
  // Árvores & Pomar
  { id: 'tree:oak', category: 'trees', label: 'Carvalho', asset: { kind: 'tree', species: 'oak' }, defaultScale: 0.72, footprintRadius: 2.1, swatch: '#4a7c3a' },
  { id: 'tree:maple', category: 'trees', label: 'Bordo', asset: { kind: 'tree', species: 'maple' }, defaultScale: 0.70, footprintRadius: 2.0, swatch: '#c95c2e' },
  { id: 'tree:birch', category: 'trees', label: 'Bétula', asset: { kind: 'tree', species: 'birch' }, defaultScale: 0.72, footprintRadius: 1.8, swatch: '#8ab852' },
  { id: 'tree:ginkgo', category: 'trees', label: 'Ginkgo', asset: { kind: 'tree', species: 'ginkgo' }, defaultScale: 0.72, footprintRadius: 1.9, swatch: '#e5b82e' },
  { id: 'tree:aspen', category: 'trees', label: 'Álamo', asset: { kind: 'tree', species: 'aspen' }, defaultScale: 0.74, footprintRadius: 1.6, swatch: '#a6c648' },
  { id: 'tree:pine', category: 'trees', label: 'Pinheiro', asset: { kind: 'tree', species: 'pine' }, defaultScale: 0.74, footprintRadius: 2.0, swatch: '#2e5d3a' },
  { id: 'tree:araucaria', category: 'trees', label: 'Araucária', asset: { kind: 'tree', species: 'araucaria' }, defaultScale: 0.72, footprintRadius: 2.2, swatch: '#2b593c' },
  { id: 'tree:cedar', category: 'trees', label: 'Cedro-do-Líbano', asset: { kind: 'tree', species: 'cedar' }, defaultScale: 0.72, footprintRadius: 2.4, swatch: '#2c5c52' },
  { id: 'tree:olive', category: 'trees', label: 'Oliveira', asset: { kind: 'tree', species: 'olive' }, defaultScale: 0.74, footprintRadius: 2.0, swatch: '#788e68' },
  { id: 'tree:mangrove', category: 'trees', label: 'Mangue-vermelho', asset: { kind: 'tree', species: 'mangrove' }, defaultScale: 0.74, footprintRadius: 2.2, swatch: '#2d6e42' },
  { id: 'tree:dragon-tree', category: 'trees', label: 'Árvore-do-Dragão', asset: { kind: 'tree', species: 'dragon-tree' }, defaultScale: 0.74, footprintRadius: 2.1, swatch: '#4a7f6c' },
  { id: 'tree:ipe-yellow', category: 'trees', label: 'Ipê-amarelo', asset: { kind: 'tree', species: 'oak', ornamental: 'ipe-yellow' }, defaultScale: 0.68, footprintRadius: 2.0, swatch: '#f2c21a' },
  { id: 'tree:cherry', category: 'trees', label: 'Cerejeira', asset: { kind: 'tree', species: 'oak', ornamental: 'cherry' }, defaultScale: 0.65, footprintRadius: 1.9, swatch: '#f29cb8' },
  { id: 'tree:jacaranda', category: 'trees', label: 'Jacarandá', asset: { kind: 'tree', species: 'oak', ornamental: 'jacaranda' }, defaultScale: 0.68, footprintRadius: 2.0, swatch: '#7862d9' },
  { id: 'tree:apple', category: 'trees', label: 'Macieira', asset: { kind: 'tree', species: 'apple' }, defaultScale: 0.72, footprintRadius: 2.0, swatch: '#d9363e' },
  { id: 'tree:orange', category: 'trees', label: 'Laranjeira', asset: { kind: 'tree', species: 'orange' }, defaultScale: 0.72, footprintRadius: 2.0, swatch: '#f28b20' },
  { id: 'tree:mango', category: 'trees', label: 'Mangueira', asset: { kind: 'tree', species: 'mango' }, defaultScale: 0.72, footprintRadius: 2.2, swatch: '#e69b2a' },
  { id: 'tree:jabuticaba', category: 'trees', label: 'Jabuticabeira', asset: { kind: 'tree', species: 'jabuticaba' }, defaultScale: 0.72, footprintRadius: 1.9, swatch: '#522266' },
  { id: 'tree:peach', category: 'trees', label: 'Pessegueiro', asset: { kind: 'tree', species: 'peach' }, defaultScale: 0.70, footprintRadius: 1.9, swatch: '#f07c5a' },

  // Arbustos
  { id: 'shrub:round', category: 'shrubs', label: 'Arbusto Arredondado', asset: { kind: 'shrub', shrubType: 'round' }, defaultScale: 1.0, footprintRadius: 0.95, swatch: '#4a7f36' },
  { id: 'shrub:spreading', category: 'shrubs', label: 'Arbusto Rasteiro', asset: { kind: 'shrub', shrubType: 'spreading' }, defaultScale: 1.0, footprintRadius: 1.05, swatch: '#548a3e' },
  { id: 'shrub:hedge', category: 'shrubs', label: 'Cerca Viva', asset: { kind: 'shrub', shrubType: 'hedge' }, defaultScale: 1.0, footprintRadius: 1.0, swatch: '#3d6e2d' },
  { id: 'shrub:azalea', category: 'shrubs', label: 'Azaleia Florida', asset: { kind: 'shrub', shrubType: 'azalea' }, defaultScale: 1.0, footprintRadius: 0.95, swatch: '#e23b84' },
  { id: 'shrub:hydrangea', category: 'shrubs', label: 'Hortênsia Azul', asset: { kind: 'shrub', shrubType: 'hydrangea' }, defaultScale: 1.0, footprintRadius: 1.0, swatch: '#5686e2' },

  // Flores e Ornamentais
  { id: 'prop:sunflower', category: 'flowers', label: 'Girassol', asset: { kind: 'prop', variant: 'sunflower' }, defaultScale: 1.05, footprintRadius: 0.65, swatch: '#f2c12e' },
  { id: 'prop:rose', category: 'flowers', label: 'Roseira', asset: { kind: 'prop', variant: 'rose' }, defaultScale: 1.15, footprintRadius: 0.62, swatch: '#d9324e' },
  { id: 'prop:tulip', category: 'flowers', label: 'Tulipas', asset: { kind: 'prop', variant: 'tulip' }, defaultScale: 1.25, footprintRadius: 0.55, swatch: '#e85b6a' },
  { id: 'prop:daisy', category: 'flowers', label: 'Margaridas', asset: { kind: 'prop', variant: 'daisy' }, defaultScale: 1.25, footprintRadius: 0.55, swatch: '#f5ecc8' },
  { id: 'prop:lily', category: 'flowers', label: 'Lírio', asset: { kind: 'prop', variant: 'lily' }, defaultScale: 1.15, footprintRadius: 0.6, swatch: '#ec6ea3' },
  { id: 'prop:hibiscus', category: 'flowers', label: 'Hibisco', asset: { kind: 'prop', variant: 'hibiscus' }, defaultScale: 1.1, footprintRadius: 0.72, swatch: '#e5394c' },
  { id: 'prop:orchid', category: 'flowers', label: 'Orquídea', asset: { kind: 'prop', variant: 'orchid' }, defaultScale: 1.2, footprintRadius: 0.55, swatch: '#d668c2' },
  { id: 'prop:bromeliad', category: 'flowers', label: 'Bromélia', asset: { kind: 'prop', variant: 'bromeliad' }, defaultScale: 1.15, footprintRadius: 0.58, swatch: '#e04832' },
  { id: 'prop:bird-of-paradise', category: 'flowers', label: 'Ave-do-paraíso', asset: { kind: 'prop', variant: 'bird-of-paradise' }, defaultScale: 1.05, footprintRadius: 0.78, swatch: '#f27824' },
  { id: 'prop:heliconia', category: 'flowers', label: 'Helicônia', asset: { kind: 'prop', variant: 'heliconia' }, defaultScale: 1.05, footprintRadius: 0.78, swatch: '#d6201c' },
  { id: 'prop:monstera', category: 'flowers', label: 'Costela-de-adão', asset: { kind: 'prop', variant: 'monstera' }, defaultScale: 1.1, footprintRadius: 0.75, swatch: '#2e6e3e' },
  { id: 'prop:snake-plant', category: 'flowers', label: 'Espada-de-são-jorge', asset: { kind: 'prop', variant: 'snake-plant' }, defaultScale: 1.15, footprintRadius: 0.55, swatch: '#3d7849' },
  { id: 'prop:aloe-vera', category: 'flowers', label: 'Babosa', asset: { kind: 'prop', variant: 'aloe-vera' }, defaultScale: 1.15, footprintRadius: 0.58, swatch: '#4e8a52' },
  { id: 'prop:agave', category: 'flowers', label: 'Agave', asset: { kind: 'prop', variant: 'agave' }, defaultScale: 1.05, footprintRadius: 0.72, swatch: '#4c808e' },
  { id: 'prop:echeveria', category: 'flowers', label: 'Echeveria', asset: { kind: 'prop', variant: 'echeveria' }, defaultScale: 1.3, footprintRadius: 0.48, swatch: '#6ba292' },
  { id: 'prop:sempervivum', category: 'flowers', label: 'Sempervivum', asset: { kind: 'prop', variant: 'sempervivum' }, defaultScale: 1.3, footprintRadius: 0.48, swatch: '#5c844c' },
  { id: 'prop:sedum', category: 'flowers', label: 'Sedum', asset: { kind: 'prop', variant: 'sedum' }, defaultScale: 1.25, footprintRadius: 0.5, swatch: '#6ca898' },
  { id: 'prop:ornamental-bamboo', category: 'flowers', label: 'Bambu Ornamental', asset: { kind: 'prop', variant: 'ornamental-bamboo' }, defaultScale: 0.95, footprintRadius: 0.85, swatch: '#5e8e38' },

  // Gramíneas
  { id: 'prop:lawn', category: 'grasses', label: 'Grama de Jardim', asset: { kind: 'prop', variant: 'lawn' }, defaultScale: 1.2, footprintRadius: 0.65, swatch: '#58943c' },
  { id: 'prop:meadow', category: 'grasses', label: 'Capim-Alto', asset: { kind: 'prop', variant: 'meadow' }, defaultScale: 1.1, footprintRadius: 0.75, swatch: '#7ba34a' },
  { id: 'prop:dry-tuft', category: 'grasses', label: 'Tufo Seco', asset: { kind: 'prop', variant: 'dry-tuft' }, defaultScale: 1.1, footprintRadius: 0.65, swatch: '#b99c58' },
  { id: 'prop:pampas', category: 'grasses', label: 'Capim-dos-Pampas', asset: { kind: 'prop', variant: 'pampas' }, defaultScale: 1.0, footprintRadius: 0.85, swatch: '#ded2bc' },
  { id: 'prop:cattail', category: 'grasses', label: 'Taboa', asset: { kind: 'prop', variant: 'cattail' }, defaultScale: 1.05, footprintRadius: 0.68, swatch: '#447c38' },
  { id: 'prop:papyrus', category: 'grasses', label: 'Papiro', asset: { kind: 'prop', variant: 'papyrus' }, defaultScale: 1.05, footprintRadius: 0.72, swatch: '#3b7c32' },

  // Flora Silvestre
  { id: 'prop:fern', category: 'wild-flora', label: 'Samambaia', asset: { kind: 'prop', variant: 'fern' }, defaultScale: 1.15, footprintRadius: 0.75, swatch: '#3e7a34' },
  { id: 'prop:mushroom', category: 'wild-flora', label: 'Cogumelos', asset: { kind: 'prop', variant: 'mushroom' }, defaultScale: 1.3, footprintRadius: 0.55, swatch: '#c94338' },
  { id: 'prop:fallen-log', category: 'wild-flora', label: 'Tronco Caído', asset: { kind: 'prop', variant: 'fallen-log' }, defaultScale: 1.1, footprintRadius: 1.15, swatch: '#6e523a' },
  { id: 'prop:stump', category: 'wild-flora', label: 'Toco com Raízes', asset: { kind: 'prop', variant: 'stump' }, defaultScale: 1.1, footprintRadius: 0.85, swatch: '#7a5c42' },
  { id: 'prop:fallen-branch', category: 'wild-flora', label: 'Galho Caído', asset: { kind: 'prop', variant: 'fallen-branch' }, defaultScale: 1.1, footprintRadius: 0.75, swatch: '#7e634a' },
  { id: 'prop:leaf-litter', category: 'wild-flora', label: 'Folhas Caídas', asset: { kind: 'prop', variant: 'leaf-litter' }, defaultScale: 1.25, footprintRadius: 0.7, swatch: '#b36b32' },

  // Verduras e Legumes
  { id: 'prop:tomato-plant', category: 'vegetables', label: 'Tomateiro', asset: { kind: 'prop', variant: 'tomato-plant' }, defaultScale: 1.05, footprintRadius: 0.75, swatch: '#d9382c' },
  { id: 'prop:corn-stalk', category: 'vegetables', label: 'Milho', asset: { kind: 'prop', variant: 'corn-stalk' }, defaultScale: 1.0, footprintRadius: 0.85, swatch: '#e8c438' },
  { id: 'prop:broccoli', category: 'vegetables', label: 'Brócolis', asset: { kind: 'prop', variant: 'broccoli' }, defaultScale: 1.25, footprintRadius: 0.58, swatch: '#2b6c26' },
  { id: 'prop:cauliflower', category: 'vegetables', label: 'Couve-Flor', asset: { kind: 'prop', variant: 'cauliflower' }, defaultScale: 1.25, footprintRadius: 0.58, swatch: '#f0e7cf' },
  { id: 'prop:eggplant', category: 'vegetables', label: 'Berinjela', asset: { kind: 'prop', variant: 'eggplant' }, defaultScale: 1.15, footprintRadius: 0.64, swatch: '#6a2e7a' },
  { id: 'prop:bell-pepper', category: 'vegetables', label: 'Pimentão', asset: { kind: 'prop', variant: 'bell-pepper' }, defaultScale: 1.15, footprintRadius: 0.62, swatch: '#d8261e' },
  { id: 'prop:lettuce', category: 'vegetables', label: 'Alface', asset: { kind: 'prop', variant: 'lettuce' }, defaultScale: 1.3, footprintRadius: 0.52, swatch: '#68ac34' },
  { id: 'prop:cabbage', category: 'vegetables', label: 'Repolho', asset: { kind: 'prop', variant: 'cabbage' }, defaultScale: 1.25, footprintRadius: 0.55, swatch: '#6c2a6a' },
  { id: 'prop:kale', category: 'vegetables', label: 'Couve', asset: { kind: 'prop', variant: 'kale' }, defaultScale: 1.2, footprintRadius: 0.58, swatch: '#2e6e36' },
  { id: 'prop:chard', category: 'vegetables', label: 'Acelga', asset: { kind: 'prop', variant: 'chard' }, defaultScale: 1.2, footprintRadius: 0.56, swatch: '#d83244' },
  { id: 'prop:carrot', category: 'vegetables', label: 'Cenoura', asset: { kind: 'prop', variant: 'carrot' }, defaultScale: 1.3, footprintRadius: 0.52, swatch: '#e86818' },
  { id: 'prop:beetroot', category: 'vegetables', label: 'Beterraba', asset: { kind: 'prop', variant: 'beetroot' }, defaultScale: 1.3, footprintRadius: 0.52, swatch: '#9e1c44' },
  { id: 'prop:radish', category: 'vegetables', label: 'Rabanete', asset: { kind: 'prop', variant: 'radish' }, defaultScale: 1.3, footprintRadius: 0.48, swatch: '#d82246' },
  { id: 'prop:potato', category: 'vegetables', label: 'Batata', asset: { kind: 'prop', variant: 'potato' }, defaultScale: 1.2, footprintRadius: 0.58, swatch: '#c9a058' },
  { id: 'prop:onion', category: 'vegetables', label: 'Cebola', asset: { kind: 'prop', variant: 'onion' }, defaultScale: 1.3, footprintRadius: 0.5, swatch: '#c88c42' },
  { id: 'prop:garlic', category: 'vegetables', label: 'Alho', asset: { kind: 'prop', variant: 'garlic' }, defaultScale: 1.3, footprintRadius: 0.48, swatch: '#ede4dc' },
  { id: 'prop:green-bean', category: 'vegetables', label: 'Vagem', asset: { kind: 'prop', variant: 'green-bean' }, defaultScale: 1.0, footprintRadius: 0.78, swatch: '#4ea232' },
  { id: 'prop:pea-plant', category: 'vegetables', label: 'Ervilha', asset: { kind: 'prop', variant: 'pea-plant' }, defaultScale: 1.05, footprintRadius: 0.72, swatch: '#56aa38' },
  { id: 'prop:cucumber', category: 'vegetables', label: 'Pepino', asset: { kind: 'prop', variant: 'cucumber' }, defaultScale: 1.05, footprintRadius: 0.72, swatch: '#2d6e28' },
  { id: 'prop:zucchini', category: 'vegetables', label: 'Abobrinha', asset: { kind: 'prop', variant: 'zucchini' }, defaultScale: 1.1, footprintRadius: 0.72, swatch: '#3b7e2c' },
  { id: 'prop:okra', category: 'vegetables', label: 'Quiabo', asset: { kind: 'prop', variant: 'okra' }, defaultScale: 1.1, footprintRadius: 0.62, swatch: '#4e8a2c' },
  { id: 'prop:jilo', category: 'vegetables', label: 'Jiló', asset: { kind: 'prop', variant: 'jilo' }, defaultScale: 1.1, footprintRadius: 0.64, swatch: '#4c9028' },
  { id: 'prop:cassava', category: 'vegetables', label: 'Mandioca', asset: { kind: 'prop', variant: 'cassava' }, defaultScale: 1.05, footprintRadius: 0.72, swatch: '#6d472c' },
  { id: 'prop:sweet-potato', category: 'vegetables', label: 'Batata-Doce', asset: { kind: 'prop', variant: 'sweet-potato' }, defaultScale: 1.15, footprintRadius: 0.66, swatch: '#982d5e' },
  { id: 'prop:spinach', category: 'vegetables', label: 'Espinafre', asset: { kind: 'prop', variant: 'spinach' }, defaultScale: 1.3, footprintRadius: 0.5, swatch: '#26662c' },
  { id: 'prop:arugula', category: 'vegetables', label: 'Rúcula', asset: { kind: 'prop', variant: 'arugula' }, defaultScale: 1.3, footprintRadius: 0.5, swatch: '#347a2c' },
  { id: 'prop:watercress', category: 'vegetables', label: 'Agrião', asset: { kind: 'prop', variant: 'watercress' }, defaultScale: 1.3, footprintRadius: 0.5, swatch: '#2e7e34' },
  { id: 'prop:leek', category: 'vegetables', label: 'Alho-Poró', asset: { kind: 'prop', variant: 'leek' }, defaultScale: 1.2, footprintRadius: 0.52, swatch: '#e9eadb' },
  { id: 'prop:scallion', category: 'vegetables', label: 'Cebolinha', asset: { kind: 'prop', variant: 'scallion' }, defaultScale: 1.25, footprintRadius: 0.5, swatch: '#3c8832' },
  { id: 'prop:artichoke', category: 'vegetables', label: 'Alcachofra', asset: { kind: 'prop', variant: 'artichoke' }, defaultScale: 1.1, footprintRadius: 0.68, swatch: '#5e7e56' },
  { id: 'prop:asparagus', category: 'vegetables', label: 'Aspargo', asset: { kind: 'prop', variant: 'asparagus' }, defaultScale: 1.15, footprintRadius: 0.54, swatch: '#488834' },

  // Frutas
  { id: 'prop:grapevine', category: 'fruits', label: 'Videira / Parreira', asset: { kind: 'prop', variant: 'grapevine' }, defaultScale: 1.05, footprintRadius: 1.1, swatch: '#6a388c' },
  { id: 'prop:banana-plant', category: 'fruits', label: 'Bananeira', asset: { kind: 'prop', variant: 'banana-plant' }, defaultScale: 1.05, footprintRadius: 1.2, swatch: '#e8c432' },
  { id: 'prop:strawberry-plant', category: 'fruits', label: 'Morangueiro', asset: { kind: 'prop', variant: 'strawberry-plant' }, defaultScale: 1.35, footprintRadius: 0.6, swatch: '#e03642' },
  { id: 'prop:watermelon', category: 'fruits', label: 'Melancia', asset: { kind: 'prop', variant: 'watermelon' }, defaultScale: 1.2, footprintRadius: 0.82, swatch: '#225e26' },
  { id: 'prop:melon', category: 'fruits', label: 'Melão', asset: { kind: 'prop', variant: 'melon' }, defaultScale: 1.2, footprintRadius: 0.78, swatch: '#d6a452' },
  { id: 'prop:pineapple-plant', category: 'fruits', label: 'Abacaxizeiro', asset: { kind: 'prop', variant: 'pineapple-plant' }, defaultScale: 1.2, footprintRadius: 0.7, swatch: '#e0a228' },
  { id: 'prop:dwarf-coconut', category: 'fruits', label: 'Coqueiro-Anão', asset: { kind: 'prop', variant: 'dwarf-coconut' }, defaultScale: 0.95, footprintRadius: 1.25, swatch: '#3e8428' },
  { id: 'prop:cashew', category: 'fruits', label: 'Cajueiro', asset: { kind: 'prop', variant: 'cashew' }, defaultScale: 1.0, footprintRadius: 1.1, swatch: '#df2c1e' },
  { id: 'prop:guava', category: 'fruits', label: 'Goiabeira', asset: { kind: 'prop', variant: 'guava' }, defaultScale: 1.0, footprintRadius: 1.05, swatch: '#a8c234' },
  { id: 'prop:pitanga', category: 'fruits', label: 'Pitangueira', asset: { kind: 'prop', variant: 'pitanga' }, defaultScale: 1.05, footprintRadius: 0.92, swatch: '#d62022' },
  { id: 'prop:acerola', category: 'fruits', label: 'Aceroleira', asset: { kind: 'prop', variant: 'acerola' }, defaultScale: 1.05, footprintRadius: 0.9, swatch: '#d81e28' },
  { id: 'prop:passionfruit-vine', category: 'fruits', label: 'Maracujazeiro', asset: { kind: 'prop', variant: 'passionfruit-vine' }, defaultScale: 1.05, footprintRadius: 1.1, swatch: '#f2c22e' },
  { id: 'prop:blackberry', category: 'fruits', label: 'Amoreira-Preta', asset: { kind: 'prop', variant: 'blackberry' }, defaultScale: 1.1, footprintRadius: 0.8, swatch: '#221428' },
  { id: 'prop:raspberry', category: 'fruits', label: 'Framboeseira', asset: { kind: 'prop', variant: 'raspberry' }, defaultScale: 1.1, footprintRadius: 0.78, swatch: '#c81c42' },
  { id: 'prop:blueberry', category: 'fruits', label: 'Mirtilo', asset: { kind: 'prop', variant: 'blueberry' }, defaultScale: 1.15, footprintRadius: 0.72, swatch: '#2d4278' },
  { id: 'prop:papaya-tree', category: 'fruits', label: 'Mamoeiro', asset: { kind: 'prop', variant: 'papaya-tree' }, defaultScale: 1.05, footprintRadius: 1.05, swatch: '#e88b2e' },
  { id: 'prop:dragonfruit-trellis', category: 'fruits', label: 'Pitaya em Tutor', asset: { kind: 'prop', variant: 'dragonfruit-trellis' }, defaultScale: 1.05, footprintRadius: 0.9, swatch: '#db3678' },
  { id: 'prop:pomegranate', category: 'fruits', label: 'Romãzeira', asset: { kind: 'prop', variant: 'pomegranate' }, defaultScale: 1.0, footprintRadius: 1.05, swatch: '#c41e2a' },
  { id: 'prop:avocado', category: 'fruits', label: 'Abacateiro', asset: { kind: 'prop', variant: 'avocado' }, defaultScale: 1.0, footprintRadius: 1.15, swatch: '#2d5824' },
  { id: 'prop:persimmon', category: 'fruits', label: 'Caquizeiro', asset: { kind: 'prop', variant: 'persimmon' }, defaultScale: 1.0, footprintRadius: 1.1, swatch: '#e85e16' },

  // Ervas e Medicinais
  { id: 'prop:basil', category: 'herbs', label: 'Manjericão', asset: { kind: 'prop', variant: 'basil' }, defaultScale: 1.3, footprintRadius: 0.55, swatch: '#4b8e3a' },
  { id: 'prop:rosemary', category: 'herbs', label: 'Alecrim', asset: { kind: 'prop', variant: 'rosemary' }, defaultScale: 1.25, footprintRadius: 0.58, swatch: '#567c52' },
  { id: 'prop:mint', category: 'herbs', label: 'Hortelã', asset: { kind: 'prop', variant: 'mint' }, defaultScale: 1.3, footprintRadius: 0.55, swatch: '#42985c' },
  { id: 'prop:parsley', category: 'herbs', label: 'Salsinha', asset: { kind: 'prop', variant: 'parsley' }, defaultScale: 1.3, footprintRadius: 0.5, swatch: '#3b8c2c' },
  { id: 'prop:coriander', category: 'herbs', label: 'Coentro', asset: { kind: 'prop', variant: 'coriander' }, defaultScale: 1.3, footprintRadius: 0.5, swatch: '#489634' },
  { id: 'prop:lavender', category: 'herbs', label: 'Lavanda', asset: { kind: 'prop', variant: 'lavender' }, defaultScale: 1.25, footprintRadius: 0.6, swatch: '#8b68cc' },
  { id: 'prop:chamomile', category: 'herbs', label: 'Camomila', asset: { kind: 'prop', variant: 'chamomile' }, defaultScale: 1.25, footprintRadius: 0.52, swatch: '#f2b824' },
  { id: 'prop:calendula', category: 'herbs', label: 'Calêndula', asset: { kind: 'prop', variant: 'calendula' }, defaultScale: 1.25, footprintRadius: 0.52, swatch: '#f07814' },
  { id: 'prop:lemongrass', category: 'herbs', label: 'Capim-Limão', asset: { kind: 'prop', variant: 'lemongrass' }, defaultScale: 1.15, footprintRadius: 0.62, swatch: '#4e8c32' },
  { id: 'prop:melissa', category: 'herbs', label: 'Erva-Cidreira', asset: { kind: 'prop', variant: 'melissa' }, defaultScale: 1.25, footprintRadius: 0.54, swatch: '#468a2e' },
  { id: 'prop:thyme', category: 'herbs', label: 'Tomilho', asset: { kind: 'prop', variant: 'thyme' }, defaultScale: 1.3, footprintRadius: 0.48, swatch: '#3e7442' },
  { id: 'prop:oregano', category: 'herbs', label: 'Orégano', asset: { kind: 'prop', variant: 'oregano' }, defaultScale: 1.3, footprintRadius: 0.5, swatch: '#467e36' },
  { id: 'prop:marjoram', category: 'herbs', label: 'Manjerona', asset: { kind: 'prop', variant: 'marjoram' }, defaultScale: 1.3, footprintRadius: 0.48, swatch: '#568452' },
  { id: 'prop:sage', category: 'herbs', label: 'Sálvia', asset: { kind: 'prop', variant: 'sage' }, defaultScale: 1.2, footprintRadius: 0.58, swatch: '#6c8c78' },
  { id: 'prop:bay-laurel', category: 'herbs', label: 'Louro', asset: { kind: 'prop', variant: 'bay-laurel' }, defaultScale: 1.15, footprintRadius: 0.62, swatch: '#2b642c' },
  { id: 'prop:ginger', category: 'herbs', label: 'Gengibre', asset: { kind: 'prop', variant: 'ginger' }, defaultScale: 1.2, footprintRadius: 0.58, swatch: '#c89a56' },
  { id: 'prop:turmeric', category: 'herbs', label: 'Cúrcuma', asset: { kind: 'prop', variant: 'turmeric' }, defaultScale: 1.2, footprintRadius: 0.58, swatch: '#d87818' },

  // Frutos & Colheitas Soltas (World Drops / Sobrevivência)
  { id: 'prop:produce-apple', category: 'produce', label: 'Maçã Solta', asset: { kind: 'prop', variant: 'produce-apple' }, defaultScale: 1.35, footprintRadius: 0.36, swatch: '#c82428' },
  { id: 'prop:produce-orange', category: 'produce', label: 'Laranja Solta', asset: { kind: 'prop', variant: 'produce-orange' }, defaultScale: 1.35, footprintRadius: 0.36, swatch: '#ec7c16' },
  { id: 'prop:produce-watermelon', category: 'produce', label: 'Melancia Solta', asset: { kind: 'prop', variant: 'produce-watermelon' }, defaultScale: 1.15, footprintRadius: 0.54, swatch: '#286428' },
  { id: 'prop:produce-banana', category: 'produce', label: 'Penca de Bananas', asset: { kind: 'prop', variant: 'produce-banana' }, defaultScale: 1.25, footprintRadius: 0.44, swatch: '#ecc828' },
  { id: 'prop:produce-pineapple', category: 'produce', label: 'Abacaxi Colhido', asset: { kind: 'prop', variant: 'produce-pineapple' }, defaultScale: 1.15, footprintRadius: 0.42, swatch: '#dc9a22' },
  { id: 'prop:produce-avocado', category: 'produce', label: 'Abacate Solto', asset: { kind: 'prop', variant: 'produce-avocado' }, defaultScale: 1.3, footprintRadius: 0.38, swatch: '#2d4c24' },
  { id: 'prop:produce-cocoa', category: 'produce', label: 'Cacau Colhido', asset: { kind: 'prop', variant: 'produce-cocoa' }, defaultScale: 1.25, footprintRadius: 0.42, swatch: '#b8421c' },
  { id: 'prop:produce-durian', category: 'produce', label: 'Durião Espinhoso', asset: { kind: 'prop', variant: 'produce-durian' }, defaultScale: 1.15, footprintRadius: 0.5, swatch: '#8b8e32' },
  { id: 'prop:produce-survival-berry', category: 'produce', label: 'Berries Survival', asset: { kind: 'prop', variant: 'produce-survival-berry' }, defaultScale: 1.4, footprintRadius: 0.34, swatch: '#c82032' },
  { id: 'prop:produce-pumpkin', category: 'produce', label: 'Abóbora de Colheita', asset: { kind: 'prop', variant: 'produce-pumpkin' }, defaultScale: 1.1, footprintRadius: 0.56, swatch: '#e46c18' },
  { id: 'prop:produce-wheat-sheaf', category: 'produce', label: 'Feixe de Trigo', asset: { kind: 'prop', variant: 'produce-wheat-sheaf' }, defaultScale: 1.15, footprintRadius: 0.48, swatch: '#d8b44c' },
  { id: 'prop:produce-mushroom', category: 'produce', label: 'Cogumelo Colhido', asset: { kind: 'prop', variant: 'produce-mushroom' }, defaultScale: 1.35, footprintRadius: 0.36, swatch: '#c43228' },

  // v1.6.0 — Expansão Global de Árvores, Survival & Pomar (preservando índices anteriores para fgb1_)
  { id: 'tree:japanese-maple', category: 'trees', label: 'Bordo-Japonês', asset: { kind: 'tree', species: 'japanese-maple' }, defaultScale: 0.72, footprintRadius: 1.8, swatch: '#b8282c' },
  { id: 'tree:beech', category: 'trees', label: 'Faia', asset: { kind: 'tree', species: 'beech' }, defaultScale: 0.72, footprintRadius: 2.1, swatch: '#4a7c3a' },
  { id: 'tree:poplar', category: 'trees', label: 'Choupo', asset: { kind: 'tree', species: 'poplar' }, defaultScale: 0.74, footprintRadius: 1.4, swatch: '#6ba446' },
  { id: 'tree:larch', category: 'trees', label: 'Lariço', asset: { kind: 'tree', species: 'larch' }, defaultScale: 0.74, footprintRadius: 1.8, swatch: '#d99824' },
  { id: 'tree:scots-pine', category: 'trees', label: 'Pinheiro-da-Escócia', asset: { kind: 'tree', species: 'scots-pine' }, defaultScale: 0.74, footprintRadius: 2.0, swatch: '#3c6e46' },
  { id: 'tree:date-palm', category: 'trees', label: 'Tamareira', asset: { kind: 'tree', species: 'date-palm' }, defaultScale: 0.74, footprintRadius: 1.9, swatch: '#64885a' },
  { id: 'tree:buriti', category: 'trees', label: 'Buriti', asset: { kind: 'tree', species: 'buriti' }, defaultScale: 0.74, footprintRadius: 1.9, swatch: '#4a883e' },
  { id: 'tree:giant-bamboo', category: 'trees', label: 'Bambu Gigante', asset: { kind: 'tree', species: 'giant-bamboo' }, defaultScale: 0.74, footprintRadius: 1.6, swatch: '#589c3a' },
  { id: 'tree:umbrella-acacia', category: 'trees', label: 'Acácia Guarda-Chuva', asset: { kind: 'tree', species: 'umbrella-acacia' }, defaultScale: 0.72, footprintRadius: 2.3, swatch: '#72983e' },
  { id: 'tree:joshua-tree', category: 'trees', label: 'Árvore-de-Josué', asset: { kind: 'tree', species: 'joshua-tree' }, defaultScale: 0.76, footprintRadius: 1.8, swatch: '#8c9c62' },
  { id: 'tree:kapok', category: 'trees', label: 'Samaúma (Kapok)', asset: { kind: 'tree', species: 'kapok' }, defaultScale: 0.70, footprintRadius: 2.6, swatch: '#3c7840' },
  { id: 'tree:pau-ferro', category: 'trees', label: 'Pau-Ferro', asset: { kind: 'tree', species: 'pau-ferro' }, defaultScale: 0.72, footprintRadius: 2.1, swatch: '#588c48' },
  { id: 'tree:cecropia', category: 'trees', label: 'Embaúba', asset: { kind: 'tree', species: 'cecropia' }, defaultScale: 0.72, footprintRadius: 1.7, swatch: '#789c72' },
  { id: 'tree:dead-snag', category: 'trees', label: 'Árvore Morta (Snag)', asset: { kind: 'tree', species: 'dead-snag' }, defaultScale: 0.74, footprintRadius: 1.6, swatch: '#9c968c' },
  { id: 'tree:charred-ashwood', category: 'trees', label: 'Árvore Queimada', asset: { kind: 'tree', species: 'charred-ashwood' }, defaultScale: 0.74, footprintRadius: 1.6, swatch: '#322b28' },
  { id: 'tree:swamp-hollow', category: 'trees', label: 'Árvore Oca de Pântano', asset: { kind: 'tree', species: 'swamp-hollow' }, defaultScale: 0.72, footprintRadius: 2.2, swatch: '#4a5a3a' },
  { id: 'tree:cocoa-tree', category: 'trees', label: 'Cacaueiro', asset: { kind: 'tree', species: 'cocoa-tree' }, defaultScale: 0.74, footprintRadius: 1.8, swatch: '#b84c20' },
  { id: 'tree:acai-tree', category: 'trees', label: 'Açaizeiro', asset: { kind: 'tree', species: 'acai-tree' }, defaultScale: 0.74, footprintRadius: 1.6, swatch: '#3a2248' },
  { id: 'tree:jackfruit-tree', category: 'trees', label: 'Jaqueira', asset: { kind: 'tree', species: 'jackfruit-tree' }, defaultScale: 0.72, footprintRadius: 2.1, swatch: '#7c9c32' },
  { id: 'tree:coffee-tree', category: 'trees', label: 'Cafeeiro', asset: { kind: 'tree', species: 'coffee-tree' }, defaultScale: 0.80, footprintRadius: 1.4, swatch: '#c42428' },

  // v1.7.0 & v1.8.0 — Trepadeiras, Berries/Fungos de Sobrevivência, Grãos, Leguminosas, PANCs, Alquímicas e Ornamentais Globais
  { id: 'prop:english-ivy', category: 'vines', label: 'Hera Inglesa', asset: { kind: 'prop', variant: 'english-ivy' }, defaultScale: 1.0, footprintRadius: 0.9, swatch: '#2e5d2e' },
  { id: 'prop:wisteria-vine', category: 'vines', label: 'Glicínia (Wisteria)', asset: { kind: 'prop', variant: 'wisteria-vine' }, defaultScale: 1.0, footprintRadius: 1.1, swatch: '#9872d8' },
  { id: 'prop:cipo-sao-joao', category: 'vines', label: 'Cipó-de-São-João', asset: { kind: 'prop', variant: 'cipo-sao-joao' }, defaultScale: 1.0, footprintRadius: 1.0, swatch: '#f26a1c' },
  { id: 'prop:bougainvillea-vine', category: 'vines', label: 'Primavera / Buganvília', asset: { kind: 'prop', variant: 'bougainvillea-vine' }, defaultScale: 1.0, footprintRadius: 1.05, swatch: '#d61c72' },
  { id: 'prop:amazon-liana', category: 'vines', label: 'Cipó Amazônico (Liana)', asset: { kind: 'prop', variant: 'amazon-liana' }, defaultScale: 1.0, footprintRadius: 0.95, swatch: '#5e4228' },
  { id: 'prop:ashvine-bramble', category: 'vines', label: 'Sarça Ashvine', asset: { kind: 'prop', variant: 'ashvine-bramble' }, defaultScale: 1.0, footprintRadius: 0.95, swatch: '#3d3632' },
  { id: 'prop:string-of-pearls', category: 'vines', label: 'Colar-de-Pérolas', asset: { kind: 'prop', variant: 'string-of-pearls' }, defaultScale: 1.15, footprintRadius: 0.65, swatch: '#589e48' },
  { id: 'prop:survival-berry-bush', category: 'fruits', label: 'Arbusto de Berries', asset: { kind: 'prop', variant: 'survival-berry-bush' }, defaultScale: 1.15, footprintRadius: 0.78, swatch: '#c62436' },
  { id: 'prop:lingonberry', category: 'fruits', label: 'Lingonberry Nórdico', asset: { kind: 'prop', variant: 'lingonberry' }, defaultScale: 1.25, footprintRadius: 0.62, swatch: '#c41c28' },
  { id: 'prop:guarana-bush', category: 'fruits', label: 'Guaranazeiro', asset: { kind: 'prop', variant: 'guarana-bush' }, defaultScale: 1.05, footprintRadius: 0.92, swatch: '#d6261e' },
  { id: 'prop:shiitake-polypore', category: 'wild-flora', label: 'Shiitake & Orelha-de-Pau', asset: { kind: 'prop', variant: 'shiitake-polypore' }, defaultScale: 1.15, footprintRadius: 0.82, swatch: '#8b5a34' },
  { id: 'prop:puffball-devilstrand', category: 'wild-flora', label: 'Fungo Devilstrand & Puffball', asset: { kind: 'prop', variant: 'puffball-devilstrand' }, defaultScale: 1.25, footprintRadius: 0.64, swatch: '#a82246' },
  { id: 'prop:wheat', category: 'vegetables', label: 'Trigo Dourado', asset: { kind: 'prop', variant: 'wheat' }, defaultScale: 1.1, footprintRadius: 0.65, swatch: '#e4b842' },
  { id: 'prop:rice', category: 'vegetables', label: 'Arroz em Espiga', asset: { kind: 'prop', variant: 'rice' }, defaultScale: 1.1, footprintRadius: 0.65, swatch: '#c8b848' },
  { id: 'prop:sugarcane', category: 'vegetables', label: 'Cana-de-Açúcar', asset: { kind: 'prop', variant: 'sugarcane' }, defaultScale: 0.95, footprintRadius: 0.78, swatch: '#7ca842' },
  { id: 'prop:cotton', category: 'vegetables', label: 'Algodoeiro', asset: { kind: 'prop', variant: 'cotton' }, defaultScale: 1.1, footprintRadius: 0.72, swatch: '#f4f0e8' },
  { id: 'prop:hemp', category: 'vegetables', label: 'Cânhamo Industrial', asset: { kind: 'prop', variant: 'hemp' }, defaultScale: 1.0, footprintRadius: 0.72, swatch: '#4a8838' },
  { id: 'prop:black-bean', category: 'vegetables', label: 'Feijão-Preto', asset: { kind: 'prop', variant: 'black-bean' }, defaultScale: 1.15, footprintRadius: 0.64, swatch: '#3d7c34' },
  { id: 'prop:soybean', category: 'vegetables', label: 'Soja', asset: { kind: 'prop', variant: 'soybean' }, defaultScale: 1.15, footprintRadius: 0.64, swatch: '#56943c' },
  { id: 'prop:peanut', category: 'vegetables', label: 'Amendoim', asset: { kind: 'prop', variant: 'peanut' }, defaultScale: 1.2, footprintRadius: 0.62, swatch: '#c89b52' },
  { id: 'prop:pumpkin-vine', category: 'vegetables', label: 'Abóbora Rasteira', asset: { kind: 'prop', variant: 'pumpkin-vine' }, defaultScale: 1.1, footprintRadius: 0.88, swatch: '#e66c18' },
  { id: 'prop:chili-pepper', category: 'vegetables', label: 'Pimenteira', asset: { kind: 'prop', variant: 'chili-pepper' }, defaultScale: 1.15, footprintRadius: 0.62, swatch: '#d6221c' },
  { id: 'prop:taioba', category: 'vegetables', label: 'Taioba (PANC)', asset: { kind: 'prop', variant: 'taioba' }, defaultScale: 1.1, footprintRadius: 0.74, swatch: '#2e6e36' },
  { id: 'prop:ora-pro-nobis', category: 'vegetables', label: 'Ora-pro-nóbis', asset: { kind: 'prop', variant: 'ora-pro-nobis' }, defaultScale: 1.05, footprintRadius: 0.78, swatch: '#e89624' },
  { id: 'prop:opium-poppy', category: 'herbs', label: 'Papoula Medicinal', asset: { kind: 'prop', variant: 'opium-poppy' }, defaultScale: 1.2, footprintRadius: 0.56, swatch: '#c4243a' },
  { id: 'prop:saffron-crocus', category: 'herbs', label: 'Açafrão Verdadeiro', asset: { kind: 'prop', variant: 'saffron-crocus' }, defaultScale: 1.3, footprintRadius: 0.48, swatch: '#8c5ad6' },
  { id: 'prop:glow-thistle', category: 'herbs', label: 'Cardo Luminescente', asset: { kind: 'prop', variant: 'glow-thistle' }, defaultScale: 1.2, footprintRadius: 0.58, swatch: '#22e0c8' },
  { id: 'prop:alchemical-lotus', category: 'herbs', label: 'Lótus Alquímico', asset: { kind: 'prop', variant: 'alchemical-lotus' }, defaultScale: 1.2, footprintRadius: 0.64, swatch: '#68b2ff' },
  { id: 'prop:passionflower', category: 'flowers', label: 'Flor-da-Paixão', asset: { kind: 'prop', variant: 'passionflower' }, defaultScale: 1.15, footprintRadius: 0.68, swatch: '#7848c6' },
  { id: 'prop:flame-lily', category: 'flowers', label: 'Lírio-Chama', asset: { kind: 'prop', variant: 'flame-lily' }, defaultScale: 1.15, footprintRadius: 0.62, swatch: '#e8341c' },
  { id: 'prop:peony', category: 'flowers', label: 'Peônia', asset: { kind: 'prop', variant: 'peony' }, defaultScale: 1.2, footprintRadius: 0.6, swatch: '#e86898' },
  { id: 'prop:dahlia', category: 'flowers', label: 'Dália', asset: { kind: 'prop', variant: 'dahlia' }, defaultScale: 1.2, footprintRadius: 0.6, swatch: '#d62856' },
  { id: 'prop:anthurium', category: 'flowers', label: 'Antúrio', asset: { kind: 'prop', variant: 'anthurium' }, defaultScale: 1.2, footprintRadius: 0.58, swatch: '#c81c28' },
  { id: 'prop:mandacaru-bloom', category: 'flowers', label: 'Flor do Mandacaru', asset: { kind: 'prop', variant: 'mandacaru-bloom' }, defaultScale: 1.05, footprintRadius: 0.72, swatch: '#f6f0dc' },
];

export function clampMapCoordinate(value: number): number {
  const rounded = Number(Math.max(-MAP_COORD_LIMIT, Math.min(MAP_COORD_LIMIT, value)).toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

export function normalizeMapRotation(degrees: number): number {
  const normalized = ((degrees % 360) + 360) % 360;
  const rounded = Number(normalized.toFixed(1));
  return rounded === 0 ? 0 : rounded;
}

export function clampMapScale(scale: number): number {
  return Number(Math.max(0.35, Math.min(2.5, scale)).toFixed(2));
}

export function getMapAssetKey(asset: MapAssetRef): string {
  if (asset.kind === 'tree') {
    return asset.ornamental ? `tree:${asset.species}:${asset.ornamental}` : `tree:${asset.species}`;
  }
  if (asset.kind === 'shrub') {
    return `shrub:${asset.shrubType}`;
  }
  return asset.subType ? `prop:${asset.variant}:${asset.subType}` : `prop:${asset.variant}`;
}

export function findPaletteItemByAsset(asset: MapAssetRef): MapPaletteItem | undefined {
  const key = getMapAssetKey(asset);
  return MAP_PALETTE_ITEMS.find(item => getMapAssetKey(item.asset) === key);
}

export function getDefaultLabelForAsset(asset: MapAssetRef): string {
  const match = findPaletteItemByAsset(asset);
  if (match) return match.label;
  if (asset.kind === 'tree') return asset.ornamental ?? asset.species;
  if (asset.kind === 'shrub') return asset.shrubType;
  return asset.variant;
}

interface PlacedFootprint {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

function hasClearance(
  x: number,
  z: number,
  radius: number,
  placed: readonly PlacedFootprint[],
  plotRadius: number,
): boolean {
  if (Math.hypot(x, z) + radius * 0.45 > plotRadius * 0.96) return false;
  for (const item of placed) {
    const minDist = (radius + item.radius) * 0.78;
    if (Math.hypot(x - item.x, z - item.z) < minDist) return false;
  }
  return true;
}

function pickFrom<T>(random: () => number, items: readonly T[]): T {
  return items[Math.floor(random() * items.length)]!;
}

function paletteItemById(id: string): MapPaletteItem {
  const found = MAP_PALETTE_ITEMS.find(item => item.id === id);
  if (!found) throw new Error(`Item de paleta desconhecido: ${id}`);
  return found;
}

export function generateBiomePlacements(
  preset: BiomePresetId,
  seed: string,
  plotRadius: number,
  density: number,
): MapPlacement[] {
  const random = createAssetRandom(`${seed}:${preset}`);
  const placements: MapPlacement[] = [];
  const footprints: PlacedFootprint[] = [];
  let nextId = 1;

  const pushItem = (
    itemId: string,
    x: number,
    z: number,
    scaleMultiplier = 1,
    fixedRotation?: number,
    ignoreClearance = false,
  ): boolean => {
    if (placements.length >= MAX_MAP_PLACEMENTS) return false;
    const item = paletteItemById(itemId);
    const scale = clampMapScale(item.defaultScale * scaleMultiplier);
    const radius = item.footprintRadius * Math.sqrt(scaleMultiplier);
    if (!ignoreClearance && !hasClearance(x, z, radius, footprints, plotRadius)) {
      return false;
    }
    const id = nextId++;
    placements.push({
      id,
      asset: item.asset,
      label: item.label,
      x: clampMapCoordinate(x),
      z: clampMapCoordinate(z),
      rotation: normalizeMapRotation(fixedRotation ?? random() * 360),
      scale,
      seed: `${seed}-${id}`,
    });
    footprints.push({ x, z, radius });
    return true;
  };

  const scatterRing = (
    itemIds: readonly string[],
    count: number,
    minRadius: number,
    maxRadius: number,
    angleStart = 0,
    angleSpan = Math.PI * 2,
    scaleRange: readonly [number, number] = [0.9, 1.12],
  ): void => {
    for (let i = 0; i < count; i++) {
      const id = itemIds[i % itemIds.length]!;
      for (let attempt = 0; attempt < 24; attempt++) {
        const angle = angleStart + random() * angleSpan;
        const r = minRadius + Math.sqrt(random()) * Math.max(0.1, maxRadius - minRadius);
        const x = Math.cos(angle) * r;
        const z = Math.sin(angle) * r;
        const scaleMult = scaleRange[0] + random() * (scaleRange[1] - scaleRange[0]);
        if (pushItem(id, x, z, scaleMult)) break;
      }
    }
  };

  const scaleCount = (base: number, min: number): number =>
    Math.max(min, Math.min(MAX_MAP_PLACEMENTS, Math.round(base * density)));

  if (preset === 'flower-garden') {
    const heroTree = pickFrom(random, ['tree:cherry', 'tree:ipe-yellow', 'tree:jacaranda'] as const);
    pushItem(heroTree, -plotRadius * 0.18, -plotRadius * 0.30, 0.96, random() * 360, true);
    pushItem('shrub:hydrangea', plotRadius * 0.34, -plotRadius * 0.30, 1.15, random() * 360, true);
    pushItem('shrub:azalea', -plotRadius * 0.46, -plotRadius * 0.04, 1.08, random() * 360, true);
    pushItem('prop:ornamental-bamboo', plotRadius * 0.48, -plotRadius * 0.12, 1.04);

    const tallMidPool = [
      'prop:sunflower',
      'prop:hibiscus',
      'prop:bird-of-paradise',
      'prop:heliconia',
      'prop:monstera',
      'prop:lily',
    ] as const;
    scatterRing(tallMidPool, scaleCount(10, 6), plotRadius * 0.16, plotRadius * 0.64, -Math.PI * 0.2, Math.PI * 1.55, [1.02, 1.24]);

    const frontBorderPool = [
      'prop:rose',
      'prop:tulip',
      'prop:daisy',
      'prop:orchid',
      'prop:bromeliad',
      'prop:echeveria',
      'prop:aloe-vera',
      'prop:snake-plant',
      'prop:lavender',
      'prop:lawn',
    ] as const;
    scatterRing(frontBorderPool, scaleCount(16, 8), plotRadius * 0.22, plotRadius * 0.85, 0, Math.PI * 2, [1.05, 1.30]);
  } else if (preset === 'vegetable-farm') {
    // 3 structured raised beds running horizontally across X, aligned with cultivated-beds ground theme
    const bedSpanX = Math.min(plotRadius * 0.72, 4.9);
    const bedZCoords = [-plotRadius * 0.42, 0, plotRadius * 0.42] as const;
    const perRow = Math.max(4, Math.min(7, Math.round(6 * density)));

    const backRowPool = [
      'prop:corn-stalk',
      'prop:tomato-plant',
      'prop:green-bean',
      'prop:cucumber',
      'prop:okra',
      'prop:tomato-plant',
      'prop:corn-stalk',
    ] as const;
    const midRowPool = [
      'prop:broccoli',
      'prop:cauliflower',
      'prop:eggplant',
      'prop:bell-pepper',
      'prop:cassava',
      'prop:artichoke',
      'prop:zucchini',
    ] as const;
    const frontRowPool = [
      'prop:lettuce',
      'prop:carrot',
      'prop:cabbage',
      'prop:beetroot',
      'prop:spinach',
      'prop:basil',
      'prop:chamomile',
    ] as const;
    const rows = [backRowPool, midRowPool, frontRowPool] as const;

    for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
      const pool = rows[rowIndex]!;
      const baseZ = bedZCoords[rowIndex]!;
      const rowScaleBoost = rowIndex === 2 ? 1.18 : rowIndex === 1 ? 1.08 : 1.0;
      for (let col = 0; col < perRow; col++) {
        const t = perRow === 1 ? 0 : col / (perRow - 1) - 0.5;
        const x = t * bedSpanX * 2 + (random() - 0.5) * 0.16;
        const z = baseZ + (random() - 0.5) * 0.16;
        const itemId = pool[col % pool.length]!;
        const scaleMult = rowScaleBoost * (0.94 + random() * 0.16);
        pushItem(itemId, x, z, scaleMult, (random() - 0.5) * 32, true);
      }
    }

    // Companion aromatic herb corners flanking the beds
    const cornerHerbs = ['prop:lavender', 'prop:mint', 'prop:sage', 'prop:lemongrass'] as const;
    const cornerX = Math.min(plotRadius * 0.84, bedSpanX + 1.1);
    pushItem(cornerHerbs[0], -cornerX, -plotRadius * 0.22, 1.16);
    pushItem(cornerHerbs[1], cornerX, -plotRadius * 0.22, 1.16);
    pushItem(cornerHerbs[2], -cornerX, plotRadius * 0.22, 1.16);
    pushItem(cornerHerbs[3], cornerX, plotRadius * 0.22, 1.16);
  } else if (preset === 'fruit-orchard') {
    // 5 spacious orchard fruit trees forming a sunlit crescent
    const orchardTrees = ['tree:apple', 'tree:orange', 'tree:mango', 'tree:jabuticaba', 'tree:peach'] as const;
    const treeCount = Math.max(3, Math.min(5, Math.round(5 * density)));
    for (let i = 0; i < treeCount; i++) {
      const frac = treeCount === 1 ? 0.5 : i / (treeCount - 1);
      const angle = Math.PI * (1.06 + frac * 0.88);
      const r = plotRadius * (0.48 + (i % 2) * 0.16);
      pushItem(
        orchardTrees[i % orchardTrees.length]!,
        Math.cos(angle) * r,
        Math.sin(angle) * r,
        0.95 + random() * 0.16,
        random() * 360,
        true,
      );
    }

    // Mid-stratum fruit plants & trellises
    const midFruits = [
      'prop:grapevine',
      'prop:banana-plant',
      'prop:papaya-tree',
      'prop:passionfruit-vine',
      'prop:pomegranate',
      'prop:blackberry',
      'prop:cashew',
    ] as const;
    scatterRing(midFruits, scaleCount(7, 4), plotRadius * 0.14, plotRadius * 0.62, -Math.PI * 0.15, Math.PI * 1.30, [1.0, 1.18]);

    // Sunny foreground berries, melons, pineapples & groundcover
    const lowFruits = [
      'prop:strawberry-plant',
      'prop:watermelon',
      'prop:melon',
      'prop:pineapple-plant',
      'prop:blueberry',
      'prop:lawn',
      'prop:basil',
      'prop:mint',
    ] as const;
    scatterRing(lowFruits, scaleCount(12, 6), plotRadius * 0.14, plotRadius * 0.78, 0, Math.PI * 2, [1.14, 1.36]);
  } else {
    // mixed-forest: stratified woodland glade (canopy trees + shrubs + ferns/mushrooms/logs/litter)
    const forestTrees = ['tree:oak', 'tree:pine', 'tree:birch', 'tree:maple', 'tree:araucaria', 'tree:ipe-yellow'] as const;
    const canopyCount = Math.max(4, Math.min(6, Math.round(6 * density)));
    for (let i = 0; i < canopyCount; i++) {
      const frac = canopyCount === 1 ? 0.5 : i / (canopyCount - 1);
      const angle = Math.PI * (0.92 + frac * 1.16);
      const r = plotRadius * (0.50 + (i % 2) * 0.18);
      pushItem(
        forestTrees[i % forestTrees.length]!,
        Math.cos(angle) * r,
        Math.sin(angle) * r,
        0.92 + random() * 0.22,
        random() * 360,
        true,
      );
    }

    // Focal fallen log & stump near the glade center
    pushItem('prop:fallen-log', -plotRadius * 0.12, plotRadius * 0.08, 1.14, 22 + random() * 35, true);
    pushItem('prop:stump', plotRadius * 0.24, -plotRadius * 0.08, 1.12, random() * 360, true);

    // Understory shrubs and tall meadow grass
    const understory = ['shrub:round', 'shrub:spreading', 'shrub:azalea', 'prop:meadow', 'prop:pampas'] as const;
    scatterRing(understory, scaleCount(7, 4), plotRadius * 0.26, plotRadius * 0.76, 0, Math.PI * 2, [1.0, 1.22]);

    // Forest floor: ferns, mushrooms, fallen branches & leaf litter
    const floorPool = [
      'prop:fern',
      'prop:mushroom',
      'prop:leaf-litter',
      'prop:fallen-branch',
      'prop:fern',
      'prop:mushroom',
      'prop:dry-tuft',
    ] as const;
    scatterRing(floorPool, scaleCount(15, 8), plotRadius * 0.12, plotRadius * 0.82, 0, Math.PI * 2, [1.06, 1.32]);
  }

  return placements;
}

export function createMapCompositionRecipe(
  preset: BiomePresetId = 'flower-garden',
  seed?: string,
  style: MapStyle = 'stylized',
): MapCompositionRecipe {
  const meta = BIOME_PRESET_META[preset];
  const resolvedSeed = seed && isValidSeed(seed) ? seed : `${meta.seedPrefix}-001`;
  const placements = generateBiomePlacements(preset, resolvedSeed, meta.defaultRadius, 1);
  return {
    schema: 'flora-gen-map',
    version: 1,
    preset,
    style,
    lod: 1,
    seed: resolvedSeed,
    plotRadius: meta.defaultRadius,
    density: 1,
    showGround: true,
    groundTheme: meta.defaultGround,
    selectedId: placements[0]?.id ?? 0,
    placements,
  };
}

function parseMapAssetRef(raw: unknown): MapAssetRef {
  if (!isRecord(raw) || typeof raw.kind !== 'string') {
    throw new Error('Referência de planta inválida no mapa.');
  }
  if (raw.kind === 'tree') {
    if (!isOption(raw.species, treeSpecies)) {
      throw new Error('Espécie de árvore inválida no mapa.');
    }
    if (raw.ornamental !== undefined && !isOption(raw.ornamental, ornamentalPresets)) {
      throw new Error('Preset ornamental inválido no mapa.');
    }
    return raw.ornamental
      ? { kind: 'tree', species: raw.species, ornamental: raw.ornamental }
      : { kind: 'tree', species: raw.species };
  }
  if (raw.kind === 'shrub') {
    if (!isOption(raw.shrubType, shrubTypes)) {
      throw new Error('Tipo de arbusto inválido no mapa.');
    }
    return { kind: 'shrub', shrubType: raw.shrubType };
  }
  if (raw.kind === 'prop') {
    if (!isOption(raw.variant, naturePropVariants)) {
      throw new Error('Variante botânica inválida no mapa.');
    }
    // Confirm the variant resolves cleanly to an active botanical category
    getCategoryForVariant(raw.variant);
    if (raw.subType !== undefined && (typeof raw.subType !== 'string' || raw.subType.length > 64)) {
      throw new Error('Subtipo botânico inválido no mapa.');
    }
    return raw.subType
      ? { kind: 'prop', variant: raw.variant, subType: raw.subType }
      : { kind: 'prop', variant: raw.variant };
  }
  throw new Error(`Tipo de asset não suportado no mapa: ${raw.kind}`);
}

export function parseMapCompositionRecipe(raw: unknown): MapCompositionRecipe {
  if (!isRecord(raw)) {
    throw new Error('Receita de mapa inválida.');
  }
  if (raw.schema !== 'flora-gen-map' || raw.version !== 1) {
    throw new Error('Formato de mapa incompatível. Esperado schema flora-gen-map v1.');
  }
  if (!isOption(raw.preset, biomePresets)) {
    throw new Error('Bioma inválido no mapa.');
  }
  if (!isOption(raw.style, mapStyles)) {
    throw new Error('Estilo visual inválido no mapa. Use PBR Estúdio (stylized) ou Cartoon Cozy (cartoon).');
  }
  if (!isAssetLod(raw.lod)) {
    throw new Error('Nível de detalhe (LOD) inválido no mapa.');
  }
  if (!isValidSeed(raw.seed)) {
    throw new Error('Seed inválida no mapa.');
  }
  if (!isBoundedNumber(raw.plotRadius, 4, 16)) {
    throw new Error('Raio do mapa fora do intervalo permitido (4 a 16 m).');
  }
  if (!isBoundedNumber(raw.density, 0.4, 1.4)) {
    throw new Error('Densidade fora do intervalo permitido (0,4 a 1,4).');
  }
  if (typeof raw.showGround !== 'boolean') {
    throw new Error('Indicador de terreno inválido.');
  }
  if (!isOption(raw.groundTheme, groundThemes)) {
    throw new Error('Tema de solo inválido no mapa.');
  }
  if (!Array.isArray(raw.placements) || raw.placements.length > MAX_MAP_PLACEMENTS) {
    throw new Error(`O mapa aceita entre 0 e ${MAX_MAP_PLACEMENTS} exemplares.`);
  }

  const seenIds = new Set<number>();
  const placements: MapPlacement[] = [];
  for (const item of raw.placements) {
    if (!isRecord(item)) throw new Error('Exemplar inválido na lista do mapa.');
    if (!Number.isInteger(item.id) || (item.id as number) <= 0 || seenIds.has(item.id as number)) {
      throw new Error('Identificador de exemplar inválido ou duplicado no mapa.');
    }
    seenIds.add(item.id as number);
    const asset = parseMapAssetRef(item.asset);
    if (!isBoundedNumber(item.x, -MAP_COORD_LIMIT, MAP_COORD_LIMIT) || !isBoundedNumber(item.z, -MAP_COORD_LIMIT, MAP_COORD_LIMIT)) {
      throw new Error('Posição X/Z de exemplar fora dos limites do mapa.');
    }
    if (!isBoundedNumber(item.rotation, 0, 360)) {
      throw new Error('Rotação de exemplar fora do intervalo 0–360°.');
    }
    if (!isBoundedNumber(item.scale, 0.35, 2.5)) {
      throw new Error('Escala de exemplar fora do intervalo 0,35–2,5.');
    }
    if (!isValidSeed(item.seed)) {
      throw new Error('Seed de exemplar inválida no mapa.');
    }
    const label =
      typeof item.label === 'string' && item.label.trim().length > 0 && item.label.length <= 80
        ? item.label.trim()
        : getDefaultLabelForAsset(asset);
    placements.push({
      id: item.id as number,
      asset,
      label,
      x: clampMapCoordinate(item.x),
      z: clampMapCoordinate(item.z),
      rotation: normalizeMapRotation(item.rotation),
      scale: clampMapScale(item.scale),
      seed: item.seed,
    });
  }

  let environmentCondition: EnvironmentalCondition | undefined;
  if (raw.environmentCondition !== undefined) {
    if (!isOption(raw.environmentCondition, environmentalConditions)) {
      throw new Error('Condição ambiental inválida no mapa.');
    }
    if (raw.environmentCondition !== 'none') {
      environmentCondition = raw.environmentCondition;
    }
  }

  let forestAgeYears: number | undefined;
  if (raw.forestAgeYears !== undefined) {
    if (!isBoundedNumber(raw.forestAgeYears, 0, 120)) {
      throw new Error('Idade simulada das árvores fora do intervalo permitido (0 a 120 anos).');
    }
    const roundedYears = Math.round(raw.forestAgeYears);
    if (roundedYears > 0) {
      forestAgeYears = roundedYears;
    }
  }

  const rawSelected = typeof raw.selectedId === 'number' && Number.isInteger(raw.selectedId) ? raw.selectedId : 0;
  const selectedId = seenIds.has(rawSelected) ? rawSelected : (placements[0]?.id ?? 0);

  return {
    schema: 'flora-gen-map',
    version: 1,
    preset: raw.preset,
    style: raw.style,
    lod: raw.lod,
    seed: raw.seed,
    plotRadius: Number(raw.plotRadius.toFixed(2)),
    density: Number(raw.density.toFixed(2)),
    showGround: raw.showGround,
    groundTheme: raw.groundTheme,
    ...(environmentCondition ? { environmentCondition } : {}),
    ...(forestAgeYears !== undefined ? { forestAgeYears } : {}),
    selectedId,
    placements,
  };
}

export function appendMapPlacement(
  recipe: MapCompositionRecipe,
  asset: MapAssetRef,
  x: number,
  z: number,
): MapCompositionRecipe {
  if (recipe.placements.length >= MAX_MAP_PLACEMENTS) {
    throw new Error(`Limite de ${MAX_MAP_PLACEMENTS} exemplares no mapa atingido.`);
  }
  const nextId = recipe.placements.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const paletteItem = findPaletteItemByAsset(asset);
  const random = createAssetRandom(`${recipe.seed}:add:${nextId}`);
  const placement: MapPlacement = {
    id: nextId,
    asset,
    label: paletteItem?.label ?? getDefaultLabelForAsset(asset),
    x: clampMapCoordinate(x),
    z: clampMapCoordinate(z),
    rotation: normalizeMapRotation(random() * 360),
    scale: paletteItem?.defaultScale ?? 1,
    seed: `${recipe.seed}-${nextId}`,
  };
  return {
    ...recipe,
    selectedId: nextId,
    placements: [...recipe.placements, placement],
  };
}

export function updateMapPlacement(
  recipe: MapCompositionRecipe,
  id: number,
  patch: Partial<Pick<MapPlacement, 'x' | 'z' | 'rotation' | 'scale'>>,
): MapCompositionRecipe {
  return {
    ...recipe,
    placements: recipe.placements.map(item =>
      item.id !== id
        ? item
        : {
            ...item,
            x: patch.x !== undefined ? clampMapCoordinate(patch.x) : item.x,
            z: patch.z !== undefined ? clampMapCoordinate(patch.z) : item.z,
            rotation: patch.rotation !== undefined ? normalizeMapRotation(patch.rotation) : item.rotation,
            scale: patch.scale !== undefined ? clampMapScale(patch.scale) : item.scale,
          },
    ),
  };
}

export function removeMapPlacement(recipe: MapCompositionRecipe, id: number): MapCompositionRecipe {
  const nextPlacements = recipe.placements.filter(item => item.id !== id);
  const nextSelected =
    recipe.selectedId === id ? (nextPlacements[0]?.id ?? 0) : recipe.selectedId;
  return {
    ...recipe,
    selectedId: nextSelected,
    placements: nextPlacements,
  };
}

export function duplicateMapPlacement(recipe: MapCompositionRecipe, id: number): MapCompositionRecipe {
  const source = recipe.placements.find(item => item.id === id);
  if (!source) return recipe;
  const offset = 1.15;
  return appendMapPlacement(recipe, source.asset, source.x + offset, source.z + offset * 0.6);
}
