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
  'vines',
  'produce',
] as const;
export type NaturePropCategory = typeof naturePropCategories[number];

export const vineSupportModes = ['wall', 'arch', 'hanging', 'ground'] as const;
export type VineSupportMode = typeof vineSupportModes[number];

export const producePresentations = ['whole', 'halved', 'cluster'] as const;
export type ProducePresentation = typeof producePresentations[number];

export const produceRipenessStates = ['unripe', 'ripe', 'overripe', 'rotten'] as const;
export type ProduceRipeness = typeof produceRipenessStates[number];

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
  // v1.8.0 Global Ornamentals (10)
  'flame-lily',
  'sturt-desert-pea',
  'golden-wattle',
  'oleander',
  'peony',
  'dahlia',
  'chrysanthemum',
  'passionflower',
  'anthurium',
  'mandacaru-bloom',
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
  // v1.7.0 Survival Fungi (2)
  'shiitake-polypore',
  'puffball-devilstrand',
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
  // v1.8.0 Legumes (7)
  'black-bean',
  'cowpea',
  'soybean',
  'chickpea',
  'lentil',
  'fava-bean',
  'peanut',
  // v1.8.0 Grains & Industrial Crops (12)
  'wheat',
  'barley',
  'rice',
  'oat',
  'rye',
  'amaranth',
  'hemp',
  'flax',
  'cotton',
  'jute',
  'sugarcane',
  'tobacco',
  // v1.8.0 Global Vegetables & PANCs (17)
  'pumpkin-vine',
  'winter-squash',
  'bok-choy',
  'rhubarb',
  'fennel',
  'turnip',
  'parsnip',
  'daikon',
  'taro-yam',
  'chili-pepper',
  'chayote',
  'maxixe',
  'taioba',
  'ora-pro-nobis',
  'warrigal-greens',
  'celery',
  'brussels-sprouts',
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
  // v1.7.0 Survival & Foraging Berries (7)
  'survival-berry-bush',
  'lingonberry',
  'cloudberry',
  'cranberry',
  'currant',
  'guarana-bush',
  'quandong',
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
  // v1.8.0 Medicinal Herbs (11)
  'opium-poppy',
  'saffron-crocus',
  'dandelion',
  'fireweed',
  'yarrow',
  'st-johns-wort',
  'stinging-nettle',
  'wolfsbane',
  'ginseng',
  'comfrey',
  'quassia-amara',
  // v1.8.0 Alchemical Herbs (3)
  'glow-thistle',
  'molineria',
  'alchemical-lotus',
] as const;

export const vineVariants = [
  'english-ivy',
  'kudzu',
  'wisteria-vine',
  'hop-vine',
  'australian-clematis',
  'cipo-sao-joao',
  'bougainvillea-vine',
  'pothos-philodendron',
  'amazon-liana',
  'ashvine-bramble',
  'string-of-pearls',
] as const;

export const produceVariants = [
  // Temperate & Mediterranean (12)
  'produce-apple',
  'produce-pear',
  'produce-peach',
  'produce-orange',
  'produce-lemon',
  'produce-cherry',
  'produce-pomegranate',
  'produce-fig',
  'produce-grape',
  'produce-persimmon',
  'produce-strawberry',
  'produce-plum',
  // Tropical, Brazilian & Asian (20)
  'produce-cashew',
  'produce-mango',
  'produce-acai',
  'produce-cocoa',
  'produce-cupuacu',
  'produce-pequi',
  'produce-jabuticaba',
  'produce-pitanga',
  'produce-guava',
  'produce-passionfruit',
  'produce-starfruit',
  'produce-dragonfruit',
  'produce-avocado',
  'produce-pineapple',
  'produce-banana',
  'produce-coconut',
  'produce-papaya',
  'produce-watermelon',
  'produce-durian',
  'produce-lychee',
  // Berries, Desert & Survival (6)
  'produce-survival-berry',
  'produce-guarana',
  'produce-date',
  'produce-prickly-pear',
  'produce-breadfruit',
  'produce-soursop',
  // Harvested Crops, Nuts & Fungi (10)
  'produce-pumpkin',
  'produce-corn-cob',
  'produce-tomato',
  'produce-chili',
  'produce-carrot',
  'produce-potato',
  'produce-onion-garlic',
  'produce-wheat-sheaf',
  'produce-brazil-nut',
  'produce-mushroom',
] as const;

export const naturePropVariants = [
  ...flowerVariants,
  ...grassVariants,
  ...wildFloraVariants,
  ...vegetableVariants,
  ...fruitVariants,
  ...herbVariants,
  ...vineVariants,
  ...produceVariants,
] as const;

export type FlowerVariant = typeof flowerVariants[number];
export type GrassVariant = typeof grassVariants[number];
export type WildFloraVariant = typeof wildFloraVariants[number];
export type VegetableVariant = typeof vegetableVariants[number];
export type FruitVariant = typeof fruitVariants[number];
export type HerbVariant = typeof herbVariants[number];
export type VineVariant = typeof vineVariants[number];
export type ProduceVariant = typeof produceVariants[number];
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
  supportMode?: VineSupportMode;
  presentation?: ProducePresentation;
  ripeness?: ProduceRipeness;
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
