import type { AssetLod } from './contract';
import { shrubArtStyles } from './vegetation-style';
import type { ShrubArtStyle } from './vegetation-style';

export type PropMeshSlot = 'surface' | 'foliage' | 'petals' | 'soil';

export const naturePropCategories = [
  'flowers',
  'grasses',
  'wild-flora',
  'vegetables',
  'fruits',
  'herbs',
] as const;
export type NaturePropCategory = typeof naturePropCategories[number];

export const flowerVariants = [
  'daisy',
  'tulip',
  'sunflower',
  'rose',
  'lily',
  'orchid',
  'hibiscus',
  'bromeliad',
  'bird-of-paradise',
  'heliconia',
  'monstera',
  'snake-plant',
  'aloe-vera',
  'agave',
  'echeveria',
  'sempervivum',
  'sedum',
  'ornamental-bamboo',
] as const;

export const grassVariants = [
  'lawn',
  'meadow',
  'dry-tuft',
  'pampas',
  'cattail',
  'papyrus',
] as const;

export const wildFloraVariants = [
  'mushroom',
  'fern',
  'cactus',
  'fallen-log',
  'stump',
  'water-lily',
  'victoria-regia',
  'lotus',
  'vine',
  'fallen-branch',
  'leaf-litter',
] as const;

export const vegetableVariants = [
  'tomato-plant',
  'corn-stalk',
  'broccoli',
  'cauliflower',
  'eggplant',
  'bell-pepper',
  'lettuce',
  'cabbage',
  'kale',
  'chard',
  'carrot',
  'beetroot',
  'radish',
  'potato',
  'onion',
  'garlic',
  'green-bean',
  'pea-plant',
  'cucumber',
  'zucchini',
  'okra',
  'jilo',
  'cassava',
  'sweet-potato',
  'spinach',
  'arugula',
  'watercress',
  'leek',
  'scallion',
  'artichoke',
  'asparagus',
] as const;

export const fruitVariants = [
  'grapevine',
  'banana-plant',
  'strawberry-plant',
  'watermelon',
  'melon',
  'pineapple-plant',
  'dwarf-coconut',
  'cashew',
  'guava',
  'pitanga',
  'acerola',
  'passionfruit-vine',
  'blackberry',
  'raspberry',
  'blueberry',
  'papaya-tree',
  'dragonfruit-trellis',
  'pomegranate',
  'avocado',
  'persimmon',
] as const;

export const herbVariants = [
  'basil',
  'rosemary',
  'mint',
  'parsley',
  'coriander',
  'lavender',
  'chamomile',
  'calendula',
  'lemongrass',
  'melissa',
  'thyme',
  'oregano',
  'marjoram',
  'sage',
  'bay-laurel',
  'ginger',
  'turmeric',
] as const;

export const naturePropVariants = [
  ...flowerVariants,
  ...grassVariants,
  ...wildFloraVariants,
  ...vegetableVariants,
  ...fruitVariants,
  ...herbVariants,
] as const;

export type FlowerVariant = typeof flowerVariants[number];
export type GrassVariant = typeof grassVariants[number];
export type WildFloraVariant = typeof wildFloraVariants[number];
export type VegetableVariant = typeof vegetableVariants[number];
export type FruitVariant = typeof fruitVariants[number];
export type HerbVariant = typeof herbVariants[number];
export type NaturePropVariant = typeof naturePropVariants[number];

export const naturePropStyles = shrubArtStyles;
export type NaturePropStyle = ShrubArtStyle;

export interface NaturePropSubtypeOption {
  readonly id: string;
  readonly label: string;
  readonly subtitle: string;
  readonly colors?: {
    readonly primary: string;
    readonly secondary: string;
    readonly accent: string;
  };
}

export interface NaturePropParameters {
  variant: NaturePropVariant;
  subType?: string;
  width: number;
  height: number;
  depth: number;
  irregularity: number;
  formFactor: number;
  accentFactor: number;
  detailCount: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  surfaceRoughness: number;
}

export interface NaturePropRecipe {
  generatorId: 'nature-prop';
  generatorVersion: 1;
  category: NaturePropCategory;
  style: NaturePropStyle;
  seed: string;
  lod: AssetLod;
  parameters: NaturePropParameters;
}

export interface NaturePropCategoryMeta {
  readonly id: NaturePropCategory;
  readonly label: string;
  readonly pluralTitle: string;
  readonly seedPrefix: string;
  readonly defaultVariant: NaturePropVariant;
  readonly variants: readonly NaturePropVariant[];
  readonly fields: readonly [
    key: 'width' | 'height' | 'depth' | 'irregularity' | 'formFactor' | 'accentFactor' | 'detailCount',
    label: string,
    min: number,
    max: number,
    step: number,
    group: 'geometry' | 'detail',
  ][];
  readonly colorLabels: {
    readonly primary: string;
    readonly secondary: string;
    readonly accent: string;
  };
}

export interface NaturePropPresetMeta {
  readonly variant: NaturePropVariant;
  readonly category: NaturePropCategory;
  readonly label: string;
  readonly subtitle: string;
  readonly seed: string;
  readonly parameters: NaturePropParameters;
}
