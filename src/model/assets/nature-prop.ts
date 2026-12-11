import {
  isAssetLod,
  isBoundedNumber,
  isHexColor,
  isOption,
  isRecord,
  isValidSeed,
} from './contract';
import type { AssetLod } from './contract';
import { shrubArtStyles } from './vegetation-style';
import type { ShrubArtStyle } from './vegetation-style';

export const naturePropCategories = [
  'flowers',
  'grasses',
  'wild-flora',
  'vegetables',
  'fruits',
  'crops',
  'rocks',
] as const;
export type NaturePropCategory = typeof naturePropCategories[number];

export const rockVariants = [
  'boulder',
  'pebble',
  'stratified',
  'mossy-outcrop',
  'river-stone',
  'crystal-cluster',
] as const;
export const flowerVariants = ['daisy', 'tulip', 'sunflower', 'rose', 'lily'] as const;
export const grassVariants = ['lawn', 'meadow', 'dry-tuft', 'pampas', 'cattail'] as const;
export const wildFloraVariants = [
  'mushroom',
  'fern',
  'cactus',
  'fallen-log',
  'stump',
  'water-lily',
  'vine',
  'fallen-branch',
  'leaf-litter',
] as const;
export const vegetableVariants = [
  'tomato-plant',
  'corn-stalk',
  'broccoli-cauliflower',
  'eggplant-pepper',
  'leafy-greens',
  'root-vegetables',
  'bean-trellis',
] as const;
export const fruitVariants = [
  'grapevine',
  'banana-plant',
  'strawberry-plant',
  'melon-vine',
  'pineapple-plant',
  'tropical-orchard',
] as const;
export const cropVariants = [
  'crop-rows',
  'vegetables',
  'fruit-harvest',
  'pumpkin',
  'garden-bed',
  'hay-bale',
] as const;

export const naturePropVariants = [
  ...flowerVariants,
  ...grassVariants,
  ...wildFloraVariants,
  ...vegetableVariants,
  ...fruitVariants,
  ...cropVariants,
  ...rockVariants,
] as const;

export type RockVariant = typeof rockVariants[number];
export type FlowerVariant = typeof flowerVariants[number];
export type GrassVariant = typeof grassVariants[number];
export type WildFloraVariant = typeof wildFloraVariants[number];
export type VegetableVariant = typeof vegetableVariants[number];
export type FruitVariant = typeof fruitVariants[number];
export type CropVariant = typeof cropVariants[number];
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

export const NATURE_PROP_CATEGORY_META: Record<NaturePropCategory, NaturePropCategoryMeta> = {
  flowers: {
    id: 'flowers',
    label: 'Flores Botânicas',
    pluralTitle: 'Flores Botânicas',
    seedPrefix: 'FG-FLWR',
    defaultVariant: 'sunflower',
    variants: flowerVariants,
    fields: [
      ['height', 'Altura do caule (m)', 0.18, 2.2, 0.02, 'geometry'],
      ['width', 'Diâmetro da flor (m)', 0.08, 0.75, 0.01, 'geometry'],
      ['depth', 'Hastes no buquê', 1, 5, 1, 'geometry'],
      ['irregularity', 'Assimetria orgânica', 0, 1.0, 0.02, 'geometry'],
      ['formFactor', 'Curvatura das pétalas', 0.1, 1.0, 0.02, 'detail'],
      ['accentFactor', 'Abertura (botão → plena)', 0.12, 1.0, 0.02, 'detail'],
      ['detailCount', 'Pétalas por camada', 5, 28, 1, 'detail'],
    ],
    colorLabels: {
      primary: 'Cor das flores',
      secondary: 'Caule e folhas',
      accent: 'Miolo / estames',
    },
  },
  grasses: {
    id: 'grasses',
    label: 'Gramíneas',
    pluralTitle: 'Gramíneas e Tufos',
    seedPrefix: 'FG-GRSS',
    defaultVariant: 'pampas',
    variants: grassVariants,
    fields: [
      ['width', 'Raio da touceira (m)', 0.15, 2.2, 0.05, 'geometry'],
      ['height', 'Altura das folhas (m)', 0.15, 2.8, 0.05, 'geometry'],
      ['depth', 'Largura da lâmina (cm)', 0.6, 5.5, 0.1, 'geometry'],
      ['irregularity', 'Variação orgânica', 0.05, 1.0, 0.02, 'geometry'],
      ['formFactor', 'Curvatura / caimento', 0.05, 1.0, 0.02, 'detail'],
      ['accentFactor', 'Plumas / espigas', 0, 1.0, 0.02, 'detail'],
      ['detailCount', 'Quantidade de lâminas', 16, 160, 4, 'detail'],
    ],
    colorLabels: {
      primary: 'Lâminas (pontas)',
      secondary: 'Base / colmo',
      accent: 'Plumas / espigas',
    },
  },
  'wild-flora': {
    id: 'wild-flora',
    label: 'Flora Silvestre',
    pluralTitle: 'Flora Silvestre & Floresta',
    seedPrefix: 'FG-WILD',
    defaultVariant: 'mushroom',
    variants: wildFloraVariants,
    fields: [
      ['width', 'Largura / espalhamento (m)', 0.2, 3.6, 0.05, 'geometry'],
      ['height', 'Altura (m)', 0.12, 3.4, 0.05, 'geometry'],
      ['depth', 'Profundidade / diâmetro (m)', 0.2, 2.8, 0.05, 'geometry'],
      ['irregularity', 'Assimetria natural', 0.05, 1.0, 0.02, 'geometry'],
      ['formFactor', 'Curvatura / caimento', 0.05, 1.0, 0.02, 'detail'],
      ['accentFactor', 'Musgo / flores / manchas', 0, 1.0, 0.05, 'detail'],
      ['detailCount', 'Elementos no conjunto', 1, 24, 1, 'detail'],
    ],
    colorLabels: {
      primary: 'Corpo principal',
      secondary: 'Caule / madeira / sombra',
      accent: 'Detalhes / flores / musgo',
    },
  },
  vegetables: {
    id: 'vegetables',
    label: 'Verduras e Legumes',
    pluralTitle: 'Verduras, Legumes e Raízes',
    seedPrefix: 'FG-VEG',
    defaultVariant: 'tomato-plant',
    variants: vegetableVariants,
    fields: [
      ['width', 'Largura / copa (m)', 0.25, 2.8, 0.05, 'geometry'],
      ['height', 'Altura da planta (m)', 0.20, 3.0, 0.05, 'geometry'],
      ['depth', 'Profundidade (m)', 0.25, 2.8, 0.05, 'geometry'],
      ['irregularity', 'Variação orgânica', 0.05, 1.0, 0.02, 'geometry'],
      ['formFactor', 'Porte / abertura foliar', 0.10, 1.0, 0.02, 'detail'],
      ['accentFactor', 'Maturação / frutos / flores', 0.05, 1.0, 0.02, 'detail'],
      ['detailCount', 'Cachos / unidades / folhas', 2, 20, 1, 'detail'],
    ],
    colorLabels: {
      primary: 'Fruto / raiz / cabeça',
      secondary: 'Folhagem / ramos',
      accent: 'Flores / detalhes / tutor',
    },
  },
  fruits: {
    id: 'fruits',
    label: 'Frutas e Frutíferas',
    pluralTitle: 'Frutas e Plantas Frutíferas',
    seedPrefix: 'FG-FRUIT',
    defaultVariant: 'grapevine',
    variants: fruitVariants,
    fields: [
      ['width', 'Largura / copa (m)', 0.30, 3.2, 0.05, 'geometry'],
      ['height', 'Altura da planta (m)', 0.25, 3.8, 0.05, 'geometry'],
      ['depth', 'Profundidade (m)', 0.30, 3.2, 0.05, 'geometry'],
      ['irregularity', 'Variação orgânica', 0.05, 1.0, 0.02, 'geometry'],
      ['formFactor', 'Porte / abertura foliar', 0.10, 1.0, 0.02, 'detail'],
      ['accentFactor', 'Maturação / flores / frutos', 0.05, 1.0, 0.02, 'detail'],
      ['detailCount', 'Cachos / pencas / frutos', 2, 20, 1, 'detail'],
    ],
    colorLabels: {
      primary: 'Fruto principal',
      secondary: 'Folhagem / ramos',
      accent: 'Detalhes / flores / segundo fruto',
    },
  },
  crops: {
    id: 'crops',
    label: 'Lavoura e Colheita',
    pluralTitle: 'Lavoura, Horta e Colheita',
    seedPrefix: 'FG-CROP',
    defaultVariant: 'pumpkin',
    variants: cropVariants,
    fields: [
      ['width', 'Largura / extensão (m)', 0.25, 3.8, 0.05, 'geometry'],
      ['height', 'Altura (m)', 0.15, 2.6, 0.05, 'geometry'],
      ['depth', 'Profundidade (m)', 0.25, 3.8, 0.05, 'geometry'],
      ['irregularity', 'Variação orgânica', 0.05, 1.0, 0.02, 'geometry'],
      ['formFactor', 'Perfil / nervuras / formato', 0.05, 1.0, 0.02, 'detail'],
      ['accentFactor', 'Maturação / folhagem / amarras', 0, 1.0, 0.02, 'detail'],
      ['detailCount', 'Unidades / fileiras / plantas', 1, 24, 1, 'detail'],
    ],
    colorLabels: {
      primary: 'Cultivo / casca / palha',
      secondary: 'Solo / base / madeira',
      accent: 'Folhagem / espigas / amarras',
    },
  },
  rocks: {
    id: 'rocks',
    label: 'Pedras e Cristais',
    pluralTitle: 'Pedras, Rochas e Cristais',
    seedPrefix: 'FG-ROCK',
    defaultVariant: 'boulder',
    variants: rockVariants,
    fields: [
      ['width', 'Largura (m)', 0.2, 4.5, 0.05, 'geometry'],
      ['height', 'Altura (m)', 0.12, 3.6, 0.05, 'geometry'],
      ['depth', 'Profundidade (m)', 0.2, 4.5, 0.05, 'geometry'],
      ['irregularity', 'Fraturas e relevo', 0.05, 1.0, 0.02, 'geometry'],
      ['formFactor', 'Erosão / estratos / facetas', 0, 1.0, 0.02, 'detail'],
      ['accentFactor', 'Musgo / brilho apical', 0, 1.0, 0.02, 'detail'],
      ['detailCount', 'Satélites / prismas na drusa', 0, 14, 1, 'detail'],
    ],
    colorLabels: {
      primary: 'Rocha / cristal base',
      secondary: 'Fendas / matriz mineral',
      accent: 'Musgo / ápice cristalino',
    },
  },
};

export const NATURE_PROP_SUBTYPES: Partial<Record<NaturePropVariant, readonly NaturePropSubtypeOption[]>> = {
  mushroom: [
    {
      id: 'amanita',
      label: 'Amanita Muscaria',
      subtitle: 'Chapéu rubro abobadado com verrugas brancas em 3D, anel e volva bulbosa',
      colors: { primary: '#c42b22', secondary: '#e6dcc8', accent: '#f6f2e8' },
    },
    {
      id: 'bolete',
      label: 'Porcini / Boleto',
      subtitle: 'Haste robusta em barril com chapéu castanho almofadado e poros amarelos',
      colors: { primary: '#8c5328', secondary: '#dfc8a4', accent: '#c9b44c' },
    },
    {
      id: 'chanterelle',
      label: 'Cantarelo Dourado',
      subtitle: 'Chapéu em funil ondulado com falsas lamelas decorrentes sobre o talo',
      colors: { primary: '#e39d1e', secondary: '#e9ba42', accent: '#f7d972' },
    },
    {
      id: 'morel',
      label: 'Morchella (Colmeia)',
      subtitle: 'Cabeça cônica esculpida em favos profundos sobre haste creme granulada',
      colors: { primary: '#6d4c32', secondary: '#e2d4b8', accent: '#3d2818' },
    },
    {
      id: 'inkcap',
      label: 'Chapéu-de-Tinta (Coprinus)',
      subtitle: 'Grupo alto e esbelto de cúpulas plissadas em sino com borda escura',
      colors: { primary: '#d4ccbc', secondary: '#ebe6dc', accent: '#2e2a28' },
    },
    {
      id: 'bioluminescent',
      label: 'Mycena Bioluminescente',
      subtitle: 'Agrupamento delicado de chapéus translúcidos ciano-esmeralda brilhantes',
      colors: { primary: '#22c4a6', secondary: '#76e8d4', accent: '#a8fff0' },
    },
  ],
  cactus: [
    {
      id: 'saguaro',
      label: 'Saguaro Colunar',
      subtitle: 'Coluna alta costelada com braços curvos, espinhos e flores no ápice',
      colors: { primary: '#48793b', secondary: '#2c4f24', accent: '#f4c848' },
    },
    {
      id: 'prickly-pear',
      label: 'Palma / Opuntia',
      subtitle: 'Raquetes carnudas ramificadas com espinhos, flores vibrantes e figos-da-índia',
      colors: { primary: '#4f8540', secondary: '#345e29', accent: '#e03e6b' },
    },
    {
      id: 'barrel',
      label: 'Cacto Barril Dourado',
      subtitle: 'Globo fortemente costelado com aréolas douradas, coroa lanosa e brotos laterais',
      colors: { primary: '#447a38', secondary: '#2b5222', accent: '#eab62c' },
    },
    {
      id: 'organ-pipe',
      label: 'Mandacaru / Órgão',
      subtitle: 'Candelabro de múltiplas colunas arqueadas saindo da mesma base lenhosa',
      colors: { primary: '#3d7444', secondary: '#244b2b', accent: '#f5ead6' },
    },
    {
      id: 'agave-succulent',
      label: 'Agave / Suculenta',
      subtitle: 'Roseta arquitetônica de folhas carnudas azul-esverdeadas com espinhos marginais',
      colors: { primary: '#4b8676', secondary: '#2c594e', accent: '#c9a66b' },
    },
  ],
  'fallen-log': [
    {
      id: 'broken-splintered',
      label: 'Quebrado com Lascas',
      subtitle: 'Extremidades rompidas com lascas 3D irregulares, musgo aderente e orelhas-de-pau',
      colors: { primary: '#664a34', secondary: '#b89468', accent: '#446d28' },
    },
    {
      id: 'cut-mossy',
      label: 'Serrado Musgoso',
      subtitle: 'Corte com anéis concêntricos, fissuras radiais e manto espesso de musgo',
      colors: { primary: '#5e4532', secondary: '#c7a474', accent: '#3e6e24' },
    },
    {
      id: 'hollow-log',
      label: 'Tronco Oco',
      subtitle: 'Cavidade interna escurecida com borda lascada, musgo e fungos laterais',
      colors: { primary: '#573f2c', secondary: '#9a7852', accent: '#48732a' },
    },
  ],
  stump: [
    {
      id: 'fresh-cut',
      label: 'Toco Serrado com Anéis',
      subtitle: 'Corte com borda de casca fechada, anéis concêntricos, rachaduras e entalhe',
      colors: { primary: '#644932', secondary: '#c9a472', accent: '#48762c' },
    },
    {
      id: 'splintered-storm',
      label: 'Quebrado por Tempestade',
      subtitle: 'Coroa irregular de lascas altas de madeira rompida e raízes aparentes',
      colors: { primary: '#5c432e', secondary: '#b89062', accent: '#426e28' },
    },
    {
      id: 'mossy-ancient',
      label: 'Toco Antigo Musgoso',
      subtitle: 'Miolo deprimido desgastado, manto de musgo sobre raízes, samambaias e fungos',
      colors: { primary: '#543f2d', secondary: '#967752', accent: '#3d6e24' },
    },
  ],
  'water-lily': [
    {
      id: 'victoria',
      label: 'Vitória-Régia Amazônica',
      subtitle: 'Discos flutuantes com nervuras radiais, borda vertical elevada e flor multicamadas',
      colors: { primary: '#3d7d34', secondary: '#6b2f35', accent: '#f4c9d8' },
    },
    {
      id: 'lotus',
      label: 'Lótus Sagrado (Nelumbo)',
      subtitle: 'Folhas peltadas côncavas com flor elevada em taça de pétalas arredondadas',
      colors: { primary: '#45824b', secondary: '#2b5932', accent: '#f07aa6' },
    },
    {
      id: 'nymphaea',
      label: 'Nenúfar Clássico',
      subtitle: 'Folhas flutuantes recortadas em V sem sobreposição com flores em estrela côncava',
      colors: { primary: '#397830', secondary: '#23501c', accent: '#f6d8e4' },
    },
  ],
  vine: [
    {
      id: 'ivy',
      label: 'Hera Inglesa (Hedera)',
      subtitle: 'Cortina densa de folhas lobadas verde-escuras com nervuras claras e raízes aéreas',
      colors: { primary: '#356e2a', secondary: '#4c3824', accent: '#9cc95e' },
    },
    {
      id: 'wisteria',
      label: 'Glicínia (Wisteria)',
      subtitle: 'Ramos lenhosos retorcidos com folhas pinadas e cachos pendentes lilás',
      colors: { primary: '#457c32', secondary: '#5a422c', accent: '#9a72dc' },
    },
    {
      id: 'bougainvillea',
      label: 'Primavera / Buganvília',
      subtitle: 'Ramos arqueados carregados de brácteas magenta vibrantes em cachos densos',
      colors: { primary: '#3c742b', secondary: '#59402c', accent: '#d92678' },
    },
    {
      id: 'monstera-philodendron',
      label: 'Costela-de-Adão / Filodendro',
      subtitle: 'Trepadeira tropical robusta com raízes aéreas e grandes folhas fenestradas',
      colors: { primary: '#2d6e36', secondary: '#466434', accent: '#75a84c' },
    },
    {
      id: 'morning-glory',
      label: 'Ipomeia / Campainha',
      subtitle: 'Ramos finos volúveis com folhas em coração, gavinhas e flores em trombeta',
      colors: { primary: '#42842e', secondary: '#4f6e28', accent: '#5a6ce6' },
    },
  ],
  'fallen-branch': [
    {
      id: 'oak-gnarled',
      label: 'Carvalho / Floresta',
      subtitle: 'Galho retorcido multi-nível com nós, quebra lascada, raminhos finos e musgo',
      colors: { primary: '#634832', secondary: '#a8845c', accent: '#48762c' },
    },
    {
      id: 'birch-pale',
      label: 'Bétula / Casca Clara',
      subtitle: 'Ramo claro esguio com lenticelas escuras, forquilhas delicadas e folhas secas',
      colors: { primary: '#d4cdc0', secondary: '#4c4238', accent: '#c9882c' },
    },
    {
      id: 'pine-conifer',
      label: 'Pinheiro com Pinhas',
      subtitle: 'Ramo resinoso de conífera com tufos de acículas verdes e pinhas esculpidas',
      colors: { primary: '#6e4630', secondary: '#8c5a34', accent: '#366b2c' },
    },
    {
      id: 'driftwood',
      label: 'Madeira de Deriva',
      subtitle: 'Galho prateado retorcido e esculpido pela água com pontas desgastadas',
      colors: { primary: '#9e9588', secondary: '#766e64', accent: '#5e7348' },
    },
    {
      id: 'bamboo-cane',
      label: 'Bambu Quebrado',
      subtitle: 'Colmo segmentado com nós salientes, ponta lascada e brotos foliares finos',
      colors: { primary: '#7a9442', secondary: '#b8aa64', accent: '#447a2e' },
    },
  ],
  'leaf-litter': [
    {
      id: 'autumn-mix',
      label: 'Mix de Outono (Bordo e Carvalho)',
      subtitle: 'Tapete variado de folhas de bordo, carvalho e bétula em tons outonais e galhos',
      colors: { primary: '#b84c20', secondary: '#5c4128', accent: '#dea02c' },
    },
    {
      id: 'maple-palmate',
      label: 'Folhas de Bordo (Acer)',
      subtitle: 'Folhas palmadas de 5 pontas com pecíolos longos em escarlate, cobre e ouro',
      colors: { primary: '#c4321e', secondary: '#5e3d24', accent: '#e69828' },
    },
    {
      id: 'oak-acorns',
      label: 'Carvalho com Bolotas',
      subtitle: 'Folhas lobadas sinuosas de carvalho acompanhadas por bolotas 3D com cúpula',
      colors: { primary: '#9c5624', secondary: '#5a3d24', accent: '#cfa042' },
    },
    {
      id: 'tropical-fronds',
      label: 'Folhagem Tropical Seca',
      subtitle: 'Folhas largas rasgadas, folíolos de palmeira e folhas cordadas da mata úmida',
      colors: { primary: '#687830', secondary: '#5e462c', accent: '#a87d34' },
    },
    {
      id: 'pine-needles',
      label: 'Acículas de Pinheiro e Pinhas',
      subtitle: 'Manto de agulhas cruzadas de pinheiro com pinhas 3D e lascas de casca',
      colors: { primary: '#9e5828', secondary: '#5c3c22', accent: '#c9883c' },
    },
  ],
};

export function getNaturePropSubtypes(variant: NaturePropVariant): readonly NaturePropSubtypeOption[] {
  return NATURE_PROP_SUBTYPES[variant] ?? [];
}

export const NATURE_PROP_PRESETS: Record<NaturePropVariant, NaturePropPresetMeta> = {
  // ---- Flores Botânicas (5) ----
  daisy: {
    variant: 'daisy',
    category: 'flowers',
    label: 'Margarida',
    subtitle: 'Corola radial branca com miolo dourado em filotaxia',
    seed: 'FG-FLWR-DAISY',
    parameters: {
      variant: 'daisy',
      width: 0.22,
      height: 0.62,
      depth: 3,
      irregularity: 0.28,
      formFactor: 0.42,
      accentFactor: 0.92,
      detailCount: 18,
      primaryColor: '#f7f5ee',
      secondaryColor: '#3d742b',
      accentColor: '#eab314',
      surfaceRoughness: 0.62,
    },
  },
  tulip: {
    variant: 'tulip',
    category: 'flowers',
    label: 'Tulipa',
    subtitle: 'Cálice de 6 tépalas sobrepostas e folhas lanceoladas basais',
    seed: 'FG-FLWR-TULIP',
    parameters: {
      variant: 'tulip',
      width: 0.16,
      height: 0.54,
      depth: 3,
      irregularity: 0.22,
      formFactor: 0.68,
      accentFactor: 0.56,
      detailCount: 6,
      primaryColor: '#d92842',
      secondaryColor: '#3c7a38',
      accentColor: '#f0c832',
      surfaceRoughness: 0.52,
    },
  },
  sunflower: {
    variant: 'sunflower',
    category: 'flowers',
    label: 'Girassol',
    subtitle: 'Capítulo espiralado escuro com dupla coroa de raios dourados',
    seed: 'FG-FLWR-SUN',
    parameters: {
      variant: 'sunflower',
      width: 0.42,
      height: 1.48,
      depth: 1,
      irregularity: 0.25,
      formFactor: 0.48,
      accentFactor: 0.95,
      detailCount: 22,
      primaryColor: '#f2b80c',
      secondaryColor: '#3d7026',
      accentColor: '#402614',
      surfaceRoughness: 0.64,
    },
  },
  rose: {
    variant: 'rose',
    category: 'flowers',
    label: 'Rosa',
    subtitle: 'Camadas espirais aveludadas com folhas compostas no caule',
    seed: 'FG-FLWR-ROSE',
    parameters: {
      variant: 'rose',
      width: 0.20,
      height: 0.72,
      depth: 2,
      irregularity: 0.30,
      formFactor: 0.76,
      accentFactor: 0.78,
      detailCount: 9,
      primaryColor: '#c41838',
      secondaryColor: '#2d5c24',
      accentColor: '#7a0c22',
      surfaceRoughness: 0.56,
    },
  },
  lily: {
    variant: 'lily',
    category: 'flowers',
    label: 'Lírio',
    subtitle: 'Trombeta estrelada com 6 tépalas recurvadas e anteras vivas',
    seed: 'FG-FLWR-LILY',
    parameters: {
      variant: 'lily',
      width: 0.28,
      height: 0.88,
      depth: 2,
      irregularity: 0.24,
      formFactor: 0.74,
      accentFactor: 0.90,
      detailCount: 6,
      primaryColor: '#f6eff2',
      secondaryColor: '#366c2a',
      accentColor: '#d95816',
      surfaceRoughness: 0.48,
    },
  },

  // ---- Gramíneas (5) ----
  lawn: {
    variant: 'lawn',
    category: 'grasses',
    label: 'Grama de Jardim',
    subtitle: 'Touceira densa de lâminas verdes viçosas com arco suave',
    seed: 'FG-GRSS-LAWN',
    parameters: {
      variant: 'lawn',
      width: 0.65,
      height: 0.36,
      depth: 1.6,
      irregularity: 0.38,
      formFactor: 0.46,
      accentFactor: 0.0,
      detailCount: 112,
      primaryColor: '#56982e',
      secondaryColor: '#2c5b18',
      accentColor: '#b7c95e',
      surfaceRoughness: 0.64,
    },
  },
  meadow: {
    variant: 'meadow',
    category: 'grasses',
    label: 'Capim-Alto',
    subtitle: 'Fitas longas arqueadas com colmos e espigas douradas',
    seed: 'FG-GRSS-MEADOW',
    parameters: {
      variant: 'meadow',
      width: 0.85,
      height: 1.15,
      depth: 2.1,
      irregularity: 0.48,
      formFactor: 0.68,
      accentFactor: 0.75,
      detailCount: 92,
      primaryColor: '#699934',
      secondaryColor: '#3e621c',
      accentColor: '#d6ba62',
      surfaceRoughness: 0.68,
    },
  },
  'dry-tuft': {
    variant: 'dry-tuft',
    category: 'grasses',
    label: 'Tufo Seco',
    subtitle: 'Capim palha de savana com base seca e pontas dobradas',
    seed: 'FG-GRSS-DRY',
    parameters: {
      variant: 'dry-tuft',
      width: 0.78,
      height: 0.84,
      depth: 1.4,
      irregularity: 0.62,
      formFactor: 0.76,
      accentFactor: 0.45,
      detailCount: 100,
      primaryColor: '#cca852',
      secondaryColor: '#82642a',
      accentColor: '#e2cb8a',
      surfaceRoughness: 0.82,
    },
  },
  pampas: {
    variant: 'pampas',
    category: 'grasses',
    label: 'Capim-dos-Pampas',
    subtitle: 'Fonte ornamental de folhas finas com plumas plumosas creme',
    seed: 'FG-GRSS-PAMPAS',
    parameters: {
      variant: 'pampas',
      width: 1.15,
      height: 2.05,
      depth: 1.8,
      irregularity: 0.42,
      formFactor: 0.82,
      accentFactor: 0.92,
      detailCount: 116,
      primaryColor: '#6b8e48',
      secondaryColor: '#3f5a28',
      accentColor: '#ece0c6',
      surfaceRoughness: 0.78,
    },
  },
  cattail: {
    variant: 'cattail',
    category: 'grasses',
    label: 'Junco / Taboa',
    subtitle: 'Folhas eretas de brejo com espigas cilíndricas aveludadas',
    seed: 'FG-GRSS-CATTAIL',
    parameters: {
      variant: 'cattail',
      width: 0.74,
      height: 1.68,
      depth: 2.8,
      irregularity: 0.34,
      formFactor: 0.28,
      accentFactor: 0.88,
      detailCount: 64,
      primaryColor: '#487e30',
      secondaryColor: '#294e1c',
      accentColor: '#562d14',
      surfaceRoughness: 0.66,
    },
  },

  // ---- Flora Silvestre (9) ----
  mushroom: {
    variant: 'mushroom',
    category: 'wild-flora',
    label: 'Cogumelos',
    subtitle: 'Grupo florestal sem colisões com 6 espécies botânicas configuráveis',
    seed: 'FG-WILD-MUSH',
    parameters: {
      variant: 'mushroom',
      subType: 'amanita',
      width: 0.62,
      height: 0.42,
      depth: 0.56,
      irregularity: 0.40,
      formFactor: 0.58,
      accentFactor: 0.85,
      detailCount: 6,
      primaryColor: '#c42b22',
      secondaryColor: '#e6dcc8',
      accentColor: '#f6f2e8',
      surfaceRoughness: 0.56,
    },
  },
  fern: {
    variant: 'fern',
    category: 'wild-flora',
    label: 'Samambaia',
    subtitle: 'Roseta de frondes pinadas arqueadas com folíolos individuais e báculos',
    seed: 'FG-WILD-FERN',
    parameters: {
      variant: 'fern',
      width: 1.35,
      height: 0.78,
      depth: 1.35,
      irregularity: 0.34,
      formFactor: 0.72,
      accentFactor: 0.45,
      detailCount: 16,
      primaryColor: '#3f7d28',
      secondaryColor: '#254d16',
      accentColor: '#7eb642',
      surfaceRoughness: 0.66,
    },
  },
  cactus: {
    variant: 'cactus',
    category: 'wild-flora',
    label: 'Cactos e Suculentas',
    subtitle: 'Saguaro, palma opuntia, barril dourado, mandacaru e agave em 3D',
    seed: 'FG-WILD-CACT',
    parameters: {
      variant: 'cactus',
      subType: 'saguaro',
      width: 1.15,
      height: 2.45,
      depth: 0.85,
      irregularity: 0.30,
      formFactor: 0.62,
      accentFactor: 0.78,
      detailCount: 3,
      primaryColor: '#48793b',
      secondaryColor: '#2c4f24',
      accentColor: '#f4c848',
      surfaceRoughness: 0.68,
    },
  },
  'fallen-log': {
    variant: 'fallen-log',
    category: 'wild-flora',
    label: 'Tronco Caído',
    subtitle: 'Madeira tombada com extremidades lascadas/serradas e musgo aderente',
    seed: 'FG-WILD-LOG',
    parameters: {
      variant: 'fallen-log',
      subType: 'broken-splintered',
      width: 2.85,
      height: 0.58,
      depth: 0.82,
      irregularity: 0.54,
      formFactor: 0.48,
      accentFactor: 0.72,
      detailCount: 4,
      primaryColor: '#664a34',
      secondaryColor: '#b89468',
      accentColor: '#446d28',
      surfaceRoughness: 0.90,
    },
  },
  stump: {
    variant: 'stump',
    category: 'wild-flora',
    label: 'Toco com Raízes',
    subtitle: 'Base cortada ou lascada com anéis concêntricos, musgo e raízes firmes',
    seed: 'FG-WILD-STUMP',
    parameters: {
      variant: 'stump',
      subType: 'fresh-cut',
      width: 1.18,
      height: 0.74,
      depth: 1.12,
      irregularity: 0.52,
      formFactor: 0.65,
      accentFactor: 0.64,
      detailCount: 6,
      primaryColor: '#644932',
      secondaryColor: '#c9a472',
      accentColor: '#48762c',
      surfaceRoughness: 0.88,
    },
  },
  'water-lily': {
    variant: 'water-lily',
    category: 'wild-flora',
    label: 'Vitória-Régia / Lótus',
    subtitle: 'Folhas flutuantes radiais sem colisões com flor de lótus multicamadas',
    seed: 'FG-WILD-LILY',
    parameters: {
      variant: 'water-lily',
      subType: 'victoria',
      width: 1.65,
      height: 0.24,
      depth: 1.55,
      irregularity: 0.34,
      formFactor: 0.58,
      accentFactor: 0.88,
      detailCount: 5,
      primaryColor: '#3d7d34',
      secondaryColor: '#6b2f35',
      accentColor: '#f4c9d8',
      surfaceRoughness: 0.52,
    },
  },
  vine: {
    variant: 'vine',
    category: 'wild-flora',
    label: 'Trepadeira',
    subtitle: 'Hera, glicínia, primavera, costela-de-adão e ipomeia em cortina 3D',
    seed: 'FG-WILD-VINE',
    parameters: {
      variant: 'vine',
      subType: 'ivy',
      width: 1.55,
      height: 2.15,
      depth: 0.45,
      irregularity: 0.55,
      formFactor: 0.62,
      accentFactor: 0.65,
      detailCount: 12,
      primaryColor: '#356e2a',
      secondaryColor: '#4c3824',
      accentColor: '#9cc95e',
      surfaceRoughness: 0.60,
    },
  },
  'fallen-branch': {
    variant: 'fallen-branch',
    category: 'wild-flora',
    label: 'Galho Caído',
    subtitle: 'Carvalho, bétula, pinheiro com pinhas, madeira de deriva e bambu',
    seed: 'FG-WILD-BRNCH',
    parameters: {
      variant: 'fallen-branch',
      subType: 'oak-gnarled',
      width: 1.95,
      height: 0.34,
      depth: 0.92,
      irregularity: 0.60,
      formFactor: 0.52,
      accentFactor: 0.45,
      detailCount: 5,
      primaryColor: '#634832',
      secondaryColor: '#a8845c',
      accentColor: '#48762c',
      surfaceRoughness: 0.88,
    },
  },
  'leaf-litter': {
    variant: 'leaf-litter',
    category: 'wild-flora',
    label: 'Folhas Caídas',
    subtitle: 'Folhas 3D detalhadas de bordo, carvalho com bolotas, tropicais e pinheiro',
    seed: 'FG-WILD-LEAF',
    parameters: {
      variant: 'leaf-litter',
      subType: 'autumn-mix',
      width: 1.65,
      height: 0.22,
      depth: 1.65,
      irregularity: 0.65,
      formFactor: 0.68,
      accentFactor: 0.72,
      detailCount: 14,
      primaryColor: '#b84c20',
      secondaryColor: '#5c4128',
      accentColor: '#dea02c',
      surfaceRoughness: 0.74,
    },
  },

  // ---- Pedras e Rochas Naturais (5) ----
  boulder: {
    variant: 'boulder',
    category: 'rocks',
    label: 'Rocha de Campo',
    subtitle: 'Bloco granítico facetado com contato firme no solo',
    seed: 'FG-ROCK-BOULDER',
    parameters: {
      variant: 'boulder',
      width: 1.75,
      height: 1.18,
      depth: 1.48,
      irregularity: 0.62,
      formFactor: 0.45,
      accentFactor: 0.22,
      detailCount: 3,
      primaryColor: '#7f7d76',
      secondaryColor: '#4c4944',
      accentColor: '#4b6b2f',
      surfaceRoughness: 0.88,
    },
  },
  pebble: {
    variant: 'pebble',
    category: 'rocks',
    label: 'Seixos de Jardim',
    subtitle: 'Conjunto liso rolado pela água para trilhas e margens naturais',
    seed: 'FG-ROCK-PEBBLE',
    parameters: {
      variant: 'pebble',
      width: 0.68,
      height: 0.34,
      depth: 0.56,
      irregularity: 0.24,
      formFactor: 0.85,
      accentFactor: 0.05,
      detailCount: 6,
      primaryColor: '#a29c91',
      secondaryColor: '#6f695e',
      accentColor: '#5b7239',
      surfaceRoughness: 0.58,
    },
  },
  stratified: {
    variant: 'stratified',
    category: 'rocks',
    label: 'Rocha Estratificada',
    subtitle: 'Camadas sedimentares horizontais e degraus angulosos',
    seed: 'FG-ROCK-STRATA',
    parameters: {
      variant: 'stratified',
      width: 2.25,
      height: 1.45,
      depth: 1.65,
      irregularity: 0.72,
      formFactor: 0.86,
      accentFactor: 0.16,
      detailCount: 2,
      primaryColor: '#9b8368',
      secondaryColor: '#5c4734',
      accentColor: '#546b32',
      surfaceRoughness: 0.90,
    },
  },
  'mossy-outcrop': {
    variant: 'mossy-outcrop',
    category: 'rocks',
    label: 'Afloramento Musgoso',
    subtitle: 'Maciço florestal com tapete de musgo e pedras satélites',
    seed: 'FG-ROCK-MOSS',
    parameters: {
      variant: 'mossy-outcrop',
      width: 2.15,
      height: 1.32,
      depth: 1.85,
      irregularity: 0.68,
      formFactor: 0.48,
      accentFactor: 0.78,
      detailCount: 5,
      primaryColor: '#676963',
      secondaryColor: '#3a3e38',
      accentColor: '#3e6e24',
      surfaceRoughness: 0.86,
    },
  },
  'river-stone': {
    variant: 'river-stone',
    category: 'rocks',
    label: 'Pedra de Rio',
    subtitle: 'Basalto escuro polido por correnteza com brilho acetinado',
    seed: 'FG-ROCK-RIVER',
    parameters: {
      variant: 'river-stone',
      width: 1.28,
      height: 0.62,
      depth: 0.96,
      irregularity: 0.28,
      formFactor: 0.90,
      accentFactor: 0.18,
      detailCount: 4,
      primaryColor: '#53585c',
      secondaryColor: '#32363a',
      accentColor: '#3f632e',
      surfaceRoughness: 0.44,
    },
  },
  'crystal-cluster': {
    variant: 'crystal-cluster',
    category: 'rocks',
    label: 'Cristais e Drusas',
    subtitle: 'Drusa mineral de prismas hexagonais facetados com terminais piramidais',
    seed: 'FG-ROCK-CRYSTAL',
    parameters: {
      variant: 'crystal-cluster',
      width: 1.15,
      height: 1.38,
      depth: 1.12,
      irregularity: 0.36,
      formFactor: 0.84,
      accentFactor: 0.88,
      detailCount: 9,
      primaryColor: '#7e52c8',
      secondaryColor: '#382e46',
      accentColor: '#d9c4ff',
      surfaceRoughness: 0.24,
    },
  },

  // ---- Lavoura, Horta e Colheita P2 (6) ----
  'crop-rows': {
    variant: 'crop-rows',
    category: 'crops',
    label: 'Plantações em Fileira',
    subtitle: 'Sulcos arados de lavoura com fileiras de trigo dourado e espigas de milho',
    seed: 'FG-CROP-ROWS',
    parameters: {
      variant: 'crop-rows',
      width: 2.10,
      height: 1.18,
      depth: 1.85,
      irregularity: 0.32,
      formFactor: 0.64,
      accentFactor: 0.85,
      detailCount: 15,
      primaryColor: '#d8ab3e',
      secondaryColor: '#5e432c',
      accentColor: '#56842c',
      surfaceRoughness: 0.72,
    },
  },
  vegetables: {
    variant: 'vegetables',
    category: 'crops',
    label: 'Hortaliças de Horta',
    subtitle: 'Rosetas folhosas de alface e repolho com cenouras enraizadas no solo',
    seed: 'FG-CROP-VEG',
    parameters: {
      variant: 'vegetables',
      width: 1.32,
      height: 0.46,
      depth: 1.24,
      irregularity: 0.35,
      formFactor: 0.72,
      accentFactor: 0.82,
      detailCount: 9,
      primaryColor: '#559e34',
      secondaryColor: '#583e28',
      accentColor: '#e8681c',
      surfaceRoughness: 0.64,
    },
  },
  'fruit-harvest': {
    variant: 'fruit-harvest',
    category: 'crops',
    label: 'Frutas de Colheita',
    subtitle: 'Arranjo de maçãs, peras, laranjas e cachos de banana sobre esteira natural',
    seed: 'FG-CROP-FRUIT',
    parameters: {
      variant: 'fruit-harvest',
      width: 0.96,
      height: 0.44,
      depth: 0.88,
      irregularity: 0.30,
      formFactor: 0.76,
      accentFactor: 0.86,
      detailCount: 11,
      primaryColor: '#d42c28',
      secondaryColor: '#a6824c',
      accentColor: '#f0b824',
      surfaceRoughness: 0.46,
    },
  },
  pumpkin: {
    variant: 'pumpkin',
    category: 'crops',
    label: 'Abóboras e Morangas',
    subtitle: 'Morangas costeladas radialmente com pedúnculo curvo e ramas rasteiras',
    seed: 'FG-CROP-PUMPKIN',
    parameters: {
      variant: 'pumpkin',
      width: 1.25,
      height: 0.62,
      depth: 1.18,
      irregularity: 0.36,
      formFactor: 0.78,
      accentFactor: 0.74,
      detailCount: 4,
      primaryColor: '#e26a18',
      secondaryColor: '#4c3e24',
      accentColor: '#3f7628',
      surfaceRoughness: 0.58,
    },
  },
  'garden-bed': {
    variant: 'garden-bed',
    category: 'crops',
    label: 'Canteiro Cultivado',
    subtitle: 'Canteiro elevado em madeira e pedra com terra arada e mudas em grade',
    seed: 'FG-CROP-BED',
    parameters: {
      variant: 'garden-bed',
      width: 2.15,
      height: 0.58,
      depth: 1.45,
      irregularity: 0.28,
      formFactor: 0.68,
      accentFactor: 0.82,
      detailCount: 12,
      primaryColor: '#4e8f2e',
      secondaryColor: '#6e4e32',
      accentColor: '#e47a2e',
      surfaceRoughness: 0.78,
    },
  },
  'hay-bale': {
    variant: 'hay-bale',
    category: 'crops',
    label: 'Fardos de Feno',
    subtitle: 'Fardos cilíndricos e retangulares de palha dourada com cintas de amarração',
    seed: 'FG-CROP-HAY',
    parameters: {
      variant: 'hay-bale',
      width: 1.65,
      height: 0.98,
      depth: 1.42,
      irregularity: 0.34,
      formFactor: 0.70,
      accentFactor: 0.85,
      detailCount: 3,
      primaryColor: '#d4ac4c',
      secondaryColor: '#8c6928',
      accentColor: '#5c4222',
      surfaceRoughness: 0.88,
    },
  },

  // ---- Verduras, Legumes e Raízes (7) ----
  'tomato-plant': {
    variant: 'tomato-plant',
    category: 'vegetables',
    label: 'Tomateiro',
    subtitle: 'Pé tutorado em estaca com folhas pinadas, flores amarelas e cachos de tomates',
    seed: 'FG-VEG-TOMATO',
    parameters: {
      variant: 'tomato-plant',
      width: 0.92,
      height: 1.65,
      depth: 0.92,
      irregularity: 0.45,
      formFactor: 0.68,
      accentFactor: 0.88,
      detailCount: 7,
      primaryColor: '#d9281c',
      secondaryColor: '#3a7a26',
      accentColor: '#f2cf2e',
      surfaceRoughness: 0.42,
    },
  },
  'corn-stalk': {
    variant: 'corn-stalk',
    category: 'vegetables',
    label: 'Milharal / Pé de Milho',
    subtitle: 'Colmos articulados com raízes escora, folhas arqueadas, espigas douradas e pendão',
    seed: 'FG-VEG-CORN',
    parameters: {
      variant: 'corn-stalk',
      width: 1.35,
      height: 2.35,
      depth: 1.25,
      irregularity: 0.42,
      formFactor: 0.72,
      accentFactor: 0.85,
      detailCount: 4,
      primaryColor: '#efc028',
      secondaryColor: '#48882c',
      accentColor: '#d9b56a',
      surfaceRoughness: 0.66,
    },
  },
  'broccoli-cauliflower': {
    variant: 'broccoli-cauliflower',
    category: 'vegetables',
    label: 'Brócolis e Couve-flor',
    subtitle: 'Floretes volumétricos em filotaxia com folhas basais verde-azuladas de nervura clara',
    seed: 'FG-VEG-BROCCOLI',
    parameters: {
      variant: 'broccoli-cauliflower',
      width: 1.12,
      height: 0.56,
      depth: 0.86,
      irregularity: 0.38,
      formFactor: 0.74,
      accentFactor: 0.86,
      detailCount: 10,
      primaryColor: '#2e7228',
      secondaryColor: '#3e7f48',
      accentColor: '#f2ead4',
      surfaceRoughness: 0.82,
    },
  },
  'eggplant-pepper': {
    variant: 'eggplant-pepper',
    category: 'vegetables',
    label: 'Berinjela e Pimentão',
    subtitle: 'Pés hortícolas ramificados com berinjelas roxas piriformes e pimentões lobados',
    seed: 'FG-VEG-EGGPLANT',
    parameters: {
      variant: 'eggplant-pepper',
      width: 1.38,
      height: 1.02,
      depth: 0.96,
      irregularity: 0.40,
      formFactor: 0.70,
      accentFactor: 0.88,
      detailCount: 7,
      primaryColor: '#481a54',
      secondaryColor: '#387628',
      accentColor: '#d92820',
      surfaceRoughness: 0.38,
    },
  },
  'leafy-greens': {
    variant: 'leafy-greens',
    category: 'vegetables',
    label: 'Alface, Couve e Repolho',
    subtitle: 'Rosetas folhosas detalhadas de alface crespa, repolho compacto e couve-manteiga',
    seed: 'FG-VEG-GREENS',
    parameters: {
      variant: 'leafy-greens',
      width: 1.32,
      height: 0.64,
      depth: 1.12,
      irregularity: 0.44,
      formFactor: 0.76,
      accentFactor: 0.82,
      detailCount: 12,
      primaryColor: '#6d2d6b',
      secondaryColor: '#66aa36',
      accentColor: '#2f6a3c',
      surfaceRoughness: 0.74,
    },
  },
  'root-vegetables': {
    variant: 'root-vegetables',
    category: 'vegetables',
    label: 'Raízes e Bulbos',
    subtitle: 'Cenoura, beterraba, rabanete, batata, cebola e alho com ramagem botânica',
    seed: 'FG-VEG-ROOTS',
    parameters: {
      variant: 'root-vegetables',
      width: 1.24,
      height: 0.52,
      depth: 1.02,
      irregularity: 0.36,
      formFactor: 0.72,
      accentFactor: 0.84,
      detailCount: 8,
      primaryColor: '#e66a1c',
      secondaryColor: '#3f842a',
      accentColor: '#a61c46',
      surfaceRoughness: 0.64,
    },
  },
  'bean-trellis': {
    variant: 'bean-trellis',
    category: 'vegetables',
    label: 'Vagem e Ervilha',
    subtitle: 'Treliça de bambu com trepadeira em hélice, folhas trifolioladas, flores e vagens',
    seed: 'FG-VEG-BEANS',
    parameters: {
      variant: 'bean-trellis',
      width: 1.28,
      height: 1.88,
      depth: 1.06,
      irregularity: 0.42,
      formFactor: 0.74,
      accentFactor: 0.86,
      detailCount: 14,
      primaryColor: '#4fa134',
      secondaryColor: '#347424',
      accentColor: '#f5f0f7',
      surfaceRoughness: 0.62,
    },
  },

  // ---- Frutas e Frutíferas (6) ----
  grapevine: {
    variant: 'grapevine',
    category: 'fruits',
    label: 'Videira / Parreira',
    subtitle: 'Parreira lenhosa em latada com folhas palmadas, gavinhas e cachos cônicos de uvas',
    seed: 'FG-FRUIT-GRAPE',
    parameters: {
      variant: 'grapevine',
      width: 1.95,
      height: 2.15,
      depth: 1.05,
      irregularity: 0.44,
      formFactor: 0.72,
      accentFactor: 0.88,
      detailCount: 8,
      primaryColor: '#4c1e66',
      secondaryColor: '#3f7d2a',
      accentColor: '#76a832',
      surfaceRoughness: 0.42,
    },
  },
  'banana-plant': {
    variant: 'banana-plant',
    category: 'fruits',
    label: 'Bananeira',
    subtitle: 'Pseudocaule fibroso, folhas tropicais rasgadas pelo vento, cacho em pencas e coração roxo',
    seed: 'FG-FRUIT-BANANA',
    parameters: {
      variant: 'banana-plant',
      width: 2.35,
      height: 2.85,
      depth: 2.25,
      irregularity: 0.40,
      formFactor: 0.76,
      accentFactor: 0.90,
      detailCount: 6,
      primaryColor: '#ebbd26',
      secondaryColor: '#3d822a',
      accentColor: '#6f1d32',
      surfaceRoughness: 0.56,
    },
  },
  'strawberry-plant': {
    variant: 'strawberry-plant',
    category: 'fruits',
    label: 'Morangueiro',
    subtitle: 'Touceira de folhas trifolioladas serrilhadas, estolões, flores brancas e morangos pendentes',
    seed: 'FG-FRUIT-STRAWBERRY',
    parameters: {
      variant: 'strawberry-plant',
      width: 0.78,
      height: 0.42,
      depth: 0.74,
      irregularity: 0.36,
      formFactor: 0.74,
      accentFactor: 0.88,
      detailCount: 9,
      primaryColor: '#d92228',
      secondaryColor: '#3a7a28',
      accentColor: '#f8f5ec',
      surfaceRoughness: 0.44,
    },
  },
  'melon-vine': {
    variant: 'melon-vine',
    category: 'fruits',
    label: 'Melancia e Melão',
    subtitle: 'Ramas rasteiras com folhas lobadas, gavinhas, melancia rajada e melão rendilhado dourado',
    seed: 'FG-FRUIT-MELON',
    parameters: {
      variant: 'melon-vine',
      width: 1.62,
      height: 0.48,
      depth: 1.38,
      irregularity: 0.38,
      formFactor: 0.72,
      accentFactor: 0.86,
      detailCount: 6,
      primaryColor: '#256128',
      secondaryColor: '#48882e',
      accentColor: '#d6a44e',
      surfaceRoughness: 0.48,
    },
  },
  'pineapple-plant': {
    variant: 'pineapple-plant',
    category: 'fruits',
    label: 'Abacaxizeiro',
    subtitle: 'Roseta rígida de folhas em espada verde-azuladas com sincarpo escamado dourado e coroa foliar',
    seed: 'FG-FRUIT-PINEAPPLE',
    parameters: {
      variant: 'pineapple-plant',
      width: 1.18,
      height: 0.98,
      depth: 1.18,
      irregularity: 0.32,
      formFactor: 0.74,
      accentFactor: 0.90,
      detailCount: 16,
      primaryColor: '#dc9a1c',
      secondaryColor: '#3c7a56',
      accentColor: '#5c8c2c',
      surfaceRoughness: 0.64,
    },
  },
  'tropical-orchard': {
    variant: 'tropical-orchard',
    category: 'fruits',
    label: 'Frutíferas Tropicais',
    subtitle: 'Quarteto tropical: cajueiro com castanha, goiabeira, pitangueira costelada e coqueiro-anão',
    seed: 'FG-FRUIT-TROPICAL',
    parameters: {
      variant: 'tropical-orchard',
      width: 2.15,
      height: 2.05,
      depth: 1.85,
      irregularity: 0.40,
      formFactor: 0.74,
      accentFactor: 0.90,
      detailCount: 12,
      primaryColor: '#e43820',
      secondaryColor: '#3a7a2b',
      accentColor: '#e8b926',
      surfaceRoughness: 0.46,
    },
  },
};

export function isNaturePropCategory(value: unknown): value is NaturePropCategory {
  return isOption(value, naturePropCategories);
}

export function getCategoryForVariant(variant: NaturePropVariant): NaturePropCategory {
  return NATURE_PROP_PRESETS[variant].category;
}

export function createNaturePropRecipe(
  variant: NaturePropVariant = 'sunflower',
  seed?: string,
  style: NaturePropStyle = 'stylized',
): NaturePropRecipe {
  const preset = NATURE_PROP_PRESETS[variant];
  return {
    generatorId: 'nature-prop',
    generatorVersion: 1,
    category: preset.category,
    style,
    seed: seed ?? preset.seed,
    lod: 0,
    parameters: { ...preset.parameters },
  };
}

export function parseNaturePropRecipe(value: unknown): NaturePropRecipe {
  if (
    !isRecord(value)
    || value.generatorId !== 'nature-prop'
    || value.generatorVersion !== 1
    || !isOption(value.category, naturePropCategories)
    || !isOption(value.style, naturePropStyles)
    || !isValidSeed(value.seed)
    || !isAssetLod(value.lod)
    || !isRecord(value.parameters)
  ) {
    throw new Error('Receita de elemento orgânico inválida.');
  }

  const raw = value.parameters;
  const variant = naturePropVariants.find(entry => entry === raw.variant);
  if (!variant || getCategoryForVariant(variant) !== value.category) {
    throw new Error('Variante incompatível com a categoria.');
  }

  const meta = NATURE_PROP_CATEGORY_META[value.category];
  if (
    !isHexColor(raw.primaryColor)
    || !isHexColor(raw.secondaryColor)
    || !isHexColor(raw.accentColor)
    || !isBoundedNumber(raw.surfaceRoughness, 0.12, 1.0)
  ) {
    throw new Error('Cores ou rugosidade inválidas na receita.');
  }

  const subtypes = getNaturePropSubtypes(variant);
  let resolvedSubType = NATURE_PROP_PRESETS[variant].parameters.subType;
  if (raw.subType !== undefined) {
    if (typeof raw.subType !== 'string' || (subtypes.length > 0 && !subtypes.some(opt => opt.id === raw.subType))) {
      throw new Error(`Subtipo inválido para ${variant}: ${String(raw.subType)}`);
    }
    resolvedSubType = raw.subType;
  }

  const parsed: NaturePropParameters = {
    ...NATURE_PROP_PRESETS[variant].parameters,
    variant,
    ...(resolvedSubType ? { subType: resolvedSubType } : {}),
    primaryColor: raw.primaryColor,
    secondaryColor: raw.secondaryColor,
    accentColor: raw.accentColor,
    surfaceRoughness: raw.surfaceRoughness,
  };

  for (const [key, , min, max] of meta.fields) {
    const num = raw[key];
    if (!isBoundedNumber(num, min, max)) {
      throw new Error(`Parâmetro inválido: ${key}`);
    }
    parsed[key] = num;
  }

  return {
    generatorId: 'nature-prop',
    generatorVersion: 1,
    category: value.category,
    style: value.style,
    seed: value.seed,
    lod: value.lod,
    parameters: parsed,
  };
}
