/**
 * Global, survival-game, and Brazilian detached produce catalog (fruits, berries,
 * harvested vegetables, nuts, grains, and mushrooms — without trees or plants).
 *
 * Pure declarative data module (zero DOM, zero Three.js dependencies).
 */

import type {
  NaturePropPresetMeta,
  NaturePropSubtypeOption,
  ProducePresentation,
  ProduceRipeness,
  ProduceVariant,
} from './nature-prop-types';

export interface ProducePresentationOption {
  readonly id: ProducePresentation;
  readonly label: string;
  readonly hint: string;
}

export interface ProduceRipenessOption {
  readonly id: ProduceRipeness;
  readonly label: string;
  readonly hint: string;
}

export const PRODUCE_PRESENTATION_OPTIONS: readonly ProducePresentationOption[] = [
  { id: 'whole', label: 'Inteiro', hint: 'Fruto ou colheita completa pronta para chão, mesa ou inventário' },
  { id: 'halved', label: 'Cortado', hint: 'Seção transversal revelando polpa, caroço, sementes ou anéis internos' },
  { id: 'cluster', label: 'Cacho / Punhado', hint: 'Agrupamento natural (penca, cacho, punhado ou pilha colhida)' },
];

export const PRODUCE_RIPENESS_OPTIONS: readonly ProduceRipenessOption[] = [
  { id: 'unripe', label: 'Verde', hint: 'Estágio imaturo mais firme e esverdeado' },
  { id: 'ripe', label: 'Maduro', hint: 'Ponto ideal de colheita com saturação botânica plena' },
  { id: 'overripe', label: 'Passado', hint: 'Maduro avançado com tons escurecidos e leve amassado' },
  { id: 'rotten', label: 'Podre', hint: 'Deteriorado/oxidado para mecânicas de spoilage e compostagem' },
];

export interface ProduceSectionGroup {
  readonly id: 'temperate-mediterranean' | 'tropical-global' | 'berries-survival' | 'harvest-forage';
  readonly label: string;
  readonly variants: readonly ProduceVariant[];
}

export const PRODUCE_SECTION_GROUPS: readonly ProduceSectionGroup[] = [
  {
    id: 'temperate-mediterranean',
    label: 'Temperadas & Mediterrâneas',
    variants: [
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
    ],
  },
  {
    id: 'tropical-global',
    label: 'Tropicais, Brasileiras & Asiáticas',
    variants: [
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
    ],
  },
  {
    id: 'berries-survival',
    label: 'Berries, Deserto & Survival',
    variants: [
      'produce-survival-berry',
      'produce-guarana',
      'produce-date',
      'produce-prickly-pear',
      'produce-breadfruit',
      'produce-soursop',
    ],
  },
  {
    id: 'harvest-forage',
    label: 'Horta, Castanhas & Fungos',
    variants: [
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
    ],
  },
];

export const PRODUCE_SUBTYPES: Record<ProduceVariant, readonly NaturePropSubtypeOption[]> = {
  'produce-apple': [
    { id: 'fuji-red', label: 'Maçã Gala / Fuji', subtitle: 'Casca vermelha rajada com polpa creme', colors: { primary: '#c82622', secondary: '#f4e6be', accent: '#4b7a2c' } },
    { id: 'granny-green', label: 'Maçã Verde (Granny Smith)', subtitle: 'Verde-maçã brilhante e ácida', colors: { primary: '#6cb22a', secondary: '#eef2cf', accent: '#3d6e24' } },
    { id: 'golden-delicious', label: 'Maçã Dourada', subtitle: 'Casca amarelo-mel com pintinhas claras', colors: { primary: '#e2bc34', secondary: '#f7ecc4', accent: '#5a7828' } },
  ],
  'produce-pear': [
    { id: 'williams-green', label: 'Pera Williams', subtitle: 'Verde-amarelada piriforme clássica', colors: { primary: '#9db838', secondary: '#f3eccb', accent: '#5a4326' } },
    { id: 'anjou-red', label: 'Pera Vermelha', subtitle: 'Casca bordô acetinada', colors: { primary: '#9c2a2e', secondary: '#f4e8c8', accent: '#523b24' } },
    { id: 'bosc-russet', label: 'Pera Bosc Canela', subtitle: 'Casca dourado-canela rústica', colors: { primary: '#a87c38', secondary: '#f2e6c2', accent: '#4d3620' } },
  ],
  'produce-peach': [
    { id: 'velvet-peach', label: 'Pêssego Aveludado', subtitle: 'Laranja-rosado com sulco lateral e caroço', colors: { primary: '#e87c42', secondary: '#f6ba5c', accent: '#48762c' } },
    { id: 'white-peach', label: 'Pêssego Branco', subtitle: 'Casca rosada suave com polpa marfim', colors: { primary: '#e69896', secondary: '#f4e8d8', accent: '#4c7a30' } },
    { id: 'apricot-gold', label: 'Damasco Dourado', subtitle: 'Menor, âmbar intenso (Stardew / pomar)', colors: { primary: '#ec9226', secondary: '#f4b444', accent: '#543c22' } },
  ],
  'produce-orange': [
    { id: 'valencia-orange', label: 'Laranja Pera / Valência', subtitle: 'Cítrico poroso laranja vibrante com 10 gomos', colors: { primary: '#ec7c16', secondary: '#f6a828', accent: '#3f7626' } },
    { id: 'blood-orange', label: 'Laranja Sanguínea', subtitle: 'Mediterrânea com polpa rubi intensa', colors: { primary: '#d8541c', secondary: '#b81d2c', accent: '#3c6e24' } },
    { id: 'tangerine-ponkan', label: 'Tangerina / Mexerica', subtitle: 'Achatada de casca solta e gomos doces', colors: { primary: '#f06e14', secondary: '#f79c26', accent: '#3c7426' } },
  ],
  'produce-lemon': [
    { id: 'sicilian-yellow', label: 'Limão Siciliano', subtitle: 'Amarelo-vivo alongado com mamilo apical', colors: { primary: '#e8cc24', secondary: '#f6eca2', accent: '#427628' } },
    { id: 'tahiti-lime', label: 'Limão Tahiti (Lima)', subtitle: 'Verde-esmeralda aromático brasileiro', colors: { primary: '#4e9626', secondary: '#c8df88', accent: '#335f1c' } },
    { id: 'cravo-rustic', label: 'Limão-Cravo (Caipira)', subtitle: 'Casca laranja-avermelhada rústica', colors: { primary: '#df6c1c', secondary: '#f0a638', accent: '#3a6c22' } },
  ],
  'produce-cherry': [
    { id: 'bing-ruby', label: 'Cereja Bing Rubi', subtitle: 'Par brilhante com cabinhos em V', colors: { primary: '#961224', secondary: '#c82838', accent: '#4c7628' } },
    { id: 'rainier-blush', label: 'Cereja Rainier', subtitle: 'Dourada com rubor carmim', colors: { primary: '#df5c44', secondary: '#f0d884', accent: '#547c2c' } },
  ],
  'produce-pomegranate': [
    { id: 'wonderful-ruby', label: 'Romã Mediterrânea', subtitle: 'Globo coroado com câmaras de arilos rubi', colors: { primary: '#b8222c', secondary: '#e8d49c', accent: '#961422' } },
    { id: 'golden-pomegranate', label: 'Romã Dourada', subtitle: 'Casca âmbar-rosada com sementes granada', colors: { primary: '#d47e42', secondary: '#efdcb0', accent: '#b81e2c' } },
  ],
  'produce-fig': [
    { id: 'black-mission', label: 'Figo Roxo Mediterrâneo', subtitle: 'Gota púrpura escura com miolo carmesim', colors: { primary: '#4a2448', secondary: '#c4344c', accent: '#5c7c2c' } },
    { id: 'adriatic-green', label: 'Figo Verde-Mel', subtitle: 'Casca verde-limão com interior morango', colors: { primary: '#789e34', secondary: '#cc3a4e', accent: '#4e7226' } },
  ],
  'produce-grape': [
    { id: 'cabernet-purple', label: 'Uva Roxa (Cabernet)', subtitle: 'Cacho cônico denso com pruína azulada', colors: { primary: '#4c1e66', secondary: '#7e9a54', accent: '#58782c' } },
    { id: 'niagara-green', label: 'Uva Verde (Niágara)', subtitle: 'Bagos translúcidos verde-dourados', colors: { primary: '#8cb836', secondary: '#c8de8c', accent: '#4d7226' } },
    { id: 'crimson-red', label: 'Uva Rubi Rosada', subtitle: 'Bagos ovais vermelho-vinho', colors: { primary: '#9c2442', secondary: '#d89ca4', accent: '#507428' } },
  ],
  'produce-persimmon': [
    { id: 'fuyu-orange', label: 'Caqui Fuyu', subtitle: 'Achatado laranja vivo com cálice 4-lobado', colors: { primary: '#e85c18', secondary: '#f4902c', accent: '#4a6824' } },
    { id: 'rama-forte', label: 'Caqui Rama Forte', subtitle: 'Vermelho-alaranjado brilhante e macio', colors: { primary: '#d43c16', secondary: '#ec6e24', accent: '#425e20' } },
  ],
  'produce-strawberry': [
    { id: 'classic-ruby', label: 'Morango Rubi', subtitle: 'Coração escarlate com aquênios dourados', colors: { primary: '#d61c28', secondary: '#f4c6c8', accent: '#3d7c28' } },
    { id: 'white-pineberry', label: 'Pineberry Branco', subtitle: 'Polpa branca com sementes vermelhas', colors: { primary: '#f2e8dc', secondary: '#f8f2ea', accent: '#407c28' } },
  ],
  'produce-plum': [
    { id: 'purple-damson', label: 'Ameixa Roxa', subtitle: 'Casca púrpura aveludada com polpa âmbar', colors: { primary: '#56205c', secondary: '#e4a638', accent: '#5a4228' } },
    { id: 'mirabelle-gold', label: 'Ameixa Amarela', subtitle: 'Pequena e dourada de pomar europeu', colors: { primary: '#e2ae2c', secondary: '#f4cf5c', accent: '#5e4426' } },
  ],
  'produce-cashew': [
    { id: 'red-cashew', label: 'Caju Vermelho', subtitle: 'Pedúnculo suculento coroado pela castanha curva', colors: { primary: '#d82c1c', secondary: '#f4ce4c', accent: '#6b6656' } },
    { id: 'yellow-cashew', label: 'Caju Amarelo', subtitle: 'Pedúnculo dourado tradicional do Nordeste', colors: { primary: '#eab824', secondary: '#f6dc74', accent: '#686252' } },
  ],
  'produce-mango': [
    { id: 'tommy-blush', label: 'Manga Tommy / Palmer', subtitle: 'Degradê rubi-dourado com caroço achatado', colors: { primary: '#df4426', secondary: '#f4b426', accent: '#4c7626' } },
    { id: 'ataulfo-gold', label: 'Manga Ouro / Ubá', subtitle: 'Amarelo-açafrão intenso de casca fina', colors: { primary: '#f0b822', secondary: '#f6cc44', accent: '#4a7224' } },
    { id: 'green-mango', label: 'Manga Espada', subtitle: 'Casca verde-esmeralda com bico pronunciado', colors: { primary: '#4c8e2c', secondary: '#f0be34', accent: '#3c6e22' } },
  ],
  'produce-acai': [
    { id: 'purple-acai', label: 'Açaí Roxo Amazônico', subtitle: 'Bagas escuras brilhantes em cacho de palmeira', colors: { primary: '#2a1234', secondary: '#6a2662', accent: '#546c2e' } },
    { id: 'white-acai', label: 'Açaí Branco (Tingá)', subtitle: 'Variedade amazônica verde-oliva rara', colors: { primary: '#5e7634', secondary: '#c8d694', accent: '#4c6228' } },
  ],
  'produce-cocoa': [
    { id: 'forastero-gold', label: 'Cacau Forastero Ouro', subtitle: 'Vagem 10-sulcada amarela com amêndoas brancas', colors: { primary: '#e2a81e', secondary: '#f2eadc', accent: '#5e3c20' } },
    { id: 'criollo-crimson', label: 'Cacau Criollo Rubi', subtitle: 'Vagem vermelho-bordô aromática', colors: { primary: '#9c2224', secondary: '#f2e8da', accent: '#54341c' } },
    { id: 'trinitario-green', label: 'Cacau Trinitário', subtitle: 'Vagem verde-bronze recém-colhida', colors: { primary: '#648a2a', secondary: '#efe6d4', accent: '#523820' } },
  ],
  'produce-cupuacu': [
    { id: 'amazon-cupuacu', label: 'Cupuaçu Amazônico', subtitle: 'Cápsula oblonga marrom-aveludada com polpa creme', colors: { primary: '#6c4426', secondary: '#f4ebd0', accent: '#4c3018' } },
  ],
  'produce-pequi': [
    { id: 'cerrado-pequi', label: 'Pequi do Cerrado', subtitle: 'Casca verde-oliva revelando caroços amarelo-ouro', colors: { primary: '#6a8430', secondary: '#f0b618', accent: '#4c5e22' } },
  ],
  'produce-jabuticaba': [
    { id: 'sabara-black', label: 'Jabuticaba Sabará', subtitle: 'Esferas negro-violetas lustrosas com polpa pérola', colors: { primary: '#24102c', secondary: '#ece8dc', accent: '#486228' } },
  ],
  'produce-pitanga': [
    { id: 'crimson-pitanga', label: 'Pitanga Vermelha', subtitle: 'Fruto de 8 gomos fundos escarlate brilhante', colors: { primary: '#d41c20', secondary: '#ea523c', accent: '#3f7626' } },
    { id: 'black-pitanga', label: 'Pitanga Roxa (Preta)', subtitle: 'Cultivar doce quase negro de Mata Atlântica', colors: { primary: '#3a1026', secondary: '#8c223c', accent: '#3d7224' } },
  ],
  'produce-guava': [
    { id: 'red-guava', label: 'Goiaba Vermelha (Paluma)', subtitle: 'Casca verde-limão com polpa rosa-coral', colors: { primary: '#8cb432', secondary: '#e45c6c', accent: '#4a6e24' } },
    { id: 'white-guava', label: 'Goiaba Branca', subtitle: 'Polpa marfim aromática com anel de sementes', colors: { primary: '#9ec23c', secondary: '#f2ebd2', accent: '#4c6e24' } },
  ],
  'produce-passionfruit': [
    { id: 'yellow-maracuja', label: 'Maracujá Amarelo', subtitle: 'Esfera ouro com polpa âmbar e sementes pretas', colors: { primary: '#ebb822', secondary: '#f29c1c', accent: '#4d7226' } },
    { id: 'purple-granadilla', label: 'Maracujá Roxo', subtitle: 'Casca vinho-violeta aromática', colors: { primary: '#5e224e', secondary: '#ee981e', accent: '#486824' } },
  ],
  'produce-starfruit': [
    { id: 'golden-carambola', label: 'Carambola Dourada', subtitle: 'Prisma de 5 pontas formando estrela ao cortar', colors: { primary: '#e8bc22', secondary: '#f6dc66', accent: '#588228' } },
    { id: 'tart-green', label: 'Carambola Verde-Lima', subtitle: 'Arestas firmes esverdeadas', colors: { primary: '#92be34', secondary: '#d8e878', accent: '#4c7624' } },
  ],
  'produce-dragonfruit': [
    { id: 'pink-white-flesh', label: 'Pitaya Rosa (Polpa Branca)', subtitle: 'Escamas flamejantes magenta com pontas lima', colors: { primary: '#d41c68', secondary: '#f2f0ec', accent: '#6ea82a' } },
    { id: 'red-magenta-flesh', label: 'Pitaya Polpa Rubi', subtitle: 'Interior fúcsia vibrante pontilhado de sementes', colors: { primary: '#c8185c', secondary: '#b81458', accent: '#68a028' } },
    { id: 'yellow-pitaya', label: 'Pitaya Amarela', subtitle: 'Casca dourada com interior translúcido', colors: { primary: '#e8b620', secondary: '#f0eee8', accent: '#789828' } },
  ],
  'produce-avocado': [
    { id: 'hass-avocado', label: 'Abacate Hass', subtitle: 'Casca rugosa verde-escura, polpa manteiga e caroço', colors: { primary: '#2d4e22', secondary: '#c8dc66', accent: '#6e4222' } },
    { id: 'butter-avocado', label: 'Abacate Manteiga', subtitle: 'Casca lisa verde-esmeralda alongada', colors: { primary: '#48822a', secondary: '#d4e272', accent: '#784826' } },
  ],
  'produce-pineapple': [
    { id: 'golden-perola', label: 'Abacaxi Pérola / Gold', subtitle: 'Escamas em losango douradas e coroa espinhosa', colors: { primary: '#dc9c1e', secondary: '#f6dc66', accent: '#367428' } },
    { id: 'red-ornamental', label: 'Abacaxi Roxo Tropical', subtitle: 'Casca rubi-cobre de destaque', colors: { primary: '#a43038', secondary: '#f0cc5c', accent: '#426e2c' } },
  ],
  'produce-banana': [
    { id: 'cavendish-gold', label: 'Banana Nanica / Prata', subtitle: 'Crescente amarelo-ouro com 5 arestas', colors: { primary: '#ecc226', secondary: '#f4ebcc', accent: '#563c20' } },
    { id: 'plantain-green', label: 'Banana-da-Terra', subtitle: 'Grande, firme e esverdeada para culinária', colors: { primary: '#7ca232', secondary: '#f2e2aa', accent: '#4a381e' } },
    { id: 'red-dakka', label: 'Banana-Roxa (Vermelha)', subtitle: 'Casca vinho-acobreada exótica', colors: { primary: '#8e282c', secondary: '#f4e0b2', accent: '#4c321c' } },
  ],
  'produce-coconut': [
    { id: 'green-coconut', label: 'Coco Verde', subtitle: 'Casca lisa verde com água e polpa branca', colors: { primary: '#3e8426', secondary: '#f4f2ec', accent: '#586c28' } },
    { id: 'brown-husk', label: 'Coco Seco Fibroso', subtitle: 'Casca marrom peluda com 3 olhos e polpa espessa', colors: { primary: '#6c4828', secondary: '#f6f4ee', accent: '#4a3018' } },
  ],
  'produce-papaya': [
    { id: 'formosa-papaya', label: 'Mamão Formosa / Papaia', subtitle: 'Alongado alaranjado com cavidade de sementes pretas', colors: { primary: '#e88a22', secondary: '#ec5c2c', accent: '#3c6e24' } },
  ],
  'produce-watermelon': [
    { id: 'crimson-striped', label: 'Melancia Rajada', subtitle: 'Casca listrada verde com polpa rubi e sementes', colors: { primary: '#225e26', secondary: '#d82834', accent: '#78b044' } },
    { id: 'yellow-doll', label: 'Melancia Polpa Amarela', subtitle: 'Cultivar asiática doce de interior dourado', colors: { primary: '#266228', secondary: '#f0c228', accent: '#7cb248' } },
    { id: 'cantaloupe-melon', label: 'Melão Cantaloupe', subtitle: 'Casca rendilhada bege com interior salmão', colors: { primary: '#c8a668', secondary: '#ee8a38', accent: '#5a7832' } },
  ],
  'produce-durian': [
    { id: 'musang-king', label: 'Durião Asiático (CryoFall)', subtitle: 'Armadura piramidal espinhosa e polpa creme', colors: { primary: '#8a9834', secondary: '#f2d668', accent: '#625028' } },
  ],
  'produce-lychee': [
    { id: 'crimson-lychee', label: 'Lichia Vermelha', subtitle: 'Casca tuberculada rubi com polpa translúcida', colors: { primary: '#c82836', secondary: '#f2eee6', accent: '#584426' } },
    { id: 'rambutan-hairy', label: 'Rambutan Peludo', subtitle: 'Fruto do Sudeste Asiático com filamentos curvos', colors: { primary: '#d42230', secondary: '#f0ece4', accent: '#7ca232' } },
  ],
  'produce-survival-berry': [
    { id: 'red-berry', label: 'Berry Vermelha (Vida/Chá)', subtitle: 'Frutinha silvestre rubi (Rust / CryoFall)', colors: { primary: '#d62028', secondary: '#ec5858', accent: '#3d7428' } },
    { id: 'blue-berry', label: 'Berry Azul (Mirtilo/Mana)', subtitle: 'Bagas azul-índigo com pruína (Rust / Valheim)', colors: { primary: '#2b4894', secondary: '#6c84c8', accent: '#3a6e28' } },
    { id: 'yellow-berry', label: 'Berry Amarela / Cloudberry', subtitle: 'Baga âmbar ártica (Valheim / Rust)', colors: { primary: '#eab020', secondary: '#f6d464', accent: '#48742a' } },
    { id: 'green-berry', label: 'Berry Verde (Estamina)', subtitle: 'Baga verde-esmeralda (Rust / ARK)', colors: { primary: '#44a030', secondary: '#96d46c', accent: '#346622' } },
    { id: 'white-berry', label: 'Berry Branca (Neve)', subtitle: 'Snowberry translúcida (Rust / Sons of the Forest)', colors: { primary: '#e8ecee', secondary: '#f6f8fa', accent: '#487230' } },
    { id: 'black-berry', label: 'Berry Preta (Narco/Amora)', subtitle: 'Baga escura de toxina ou energia (Rust / ARK)', colors: { primary: '#241a32', secondary: '#5a3a72', accent: '#3c6826' } },
    { id: 'violet-berry', label: 'Berry Violeta (CryoFall)', subtitle: 'Baga púrpura vibrante de forrageamento', colors: { primary: '#7c28a8', secondary: '#b86ce0', accent: '#3d7228' } },
  ],
  'produce-guarana': [
    { id: 'amazon-guarana', label: 'Guaraná Aberto ("Olho")', subtitle: 'Cápsula vermelha aberta com arilo branco e semente preta', colors: { primary: '#d4221c', secondary: '#f4f0e8', accent: '#1e1a18' } },
  ],
  'produce-date': [
    { id: 'medjool-date', label: 'Tâmara Medjool (Oásis)', subtitle: 'Drupa alongada âmbar-mogno de deserto', colors: { primary: '#7a3c18', secondary: '#b86c34', accent: '#987c3c' } },
    { id: 'barhi-gold', label: 'Tâmara Dourada Fresca', subtitle: 'Crocante amarelo-mel recém-colhida', colors: { primary: '#d89c24', secondary: '#ecc65c', accent: '#7c6e2c' } },
  ],
  'produce-prickly-pear': [
    { id: 'magenta-tuna', label: 'Figo-da-Índia (Tuna Rubi)', subtitle: 'Fruto de cacto fúcsia de zonas áridas', colors: { primary: '#be2458', secondary: '#e44278', accent: '#7c8c38' } },
    { id: 'amber-tuna', label: 'Tuna Amarela do Deserto', subtitle: 'Fruto de palma dourado com aréolas', colors: { primary: '#dca024', secondary: '#f0c444', accent: '#6c8232' } },
  ],
  'produce-breadfruit': [
    { id: 'pacific-breadfruit', label: 'Fruta-Pão (Vintage Story)', subtitle: 'Globo verde-lima escamoso de polpa amilácea', colors: { primary: '#7ca436', secondary: '#f4ecd0', accent: '#566828' } },
  ],
  'produce-soursop': [
    { id: 'amazon-guanabana', label: 'Graviola / Guanabana (Green Hell)', subtitle: 'Coração verde-escuro com espinhos macios e polpa branca', colors: { primary: '#3d7428', secondary: '#f4f2ea', accent: '#284a1c' } },
    { id: 'sugar-apple', label: 'Pinha / Fruta-do-Conde', subtitle: 'Escamas arredondadas verde-glauco', colors: { primary: '#628e48', secondary: '#f2f0e6', accent: '#3e5e2e' } },
  ],
  'produce-pumpkin': [
    { id: 'classic-orange', label: 'Abóbora Clássica (Rust / Valheim)', subtitle: '10 gomos profundos laranja com cabo lenhoso retorcido', colors: { primary: '#e26a14', secondary: '#f4a238', accent: '#4d6624' } },
    { id: 'moranga-squash', label: 'Moranga / Cabotiá', subtitle: 'Achatada verde-musgo ou vermelha brasileira', colors: { primary: '#2d5828', secondary: '#ec8c22', accent: '#524426' } },
    { id: 'ghost-white', label: 'Abóbora Branca (Outono)', subtitle: 'Casca marfim cremosa decorativa', colors: { primary: '#eae4d4', secondary: '#f0b65c', accent: '#5a5230' } },
  ],
  'produce-corn-cob': [
    { id: 'golden-sweet', label: 'Espiga de Milho Ouro', subtitle: 'Fileiras regulares de grãos dourados e palha semiaberta', colors: { primary: '#edc222', secondary: '#f6df74', accent: '#6e9638' } },
    { id: 'purple-heirloom', label: 'Milho Roxo Andino', subtitle: 'Grãos violeta-escuro brilhantes', colors: { primary: '#4c1e4a', secondary: '#8e4884', accent: '#789642' } },
  ],
  'produce-tomato': [
    { id: 'heirloom-red', label: 'Tomate Caqui / Italiano', subtitle: 'Vermelho brilhante gomado com cálice estrelado', colors: { primary: '#d4261c', secondary: '#e85a44', accent: '#3c7a26' } },
    { id: 'golden-tomato', label: 'Tomate Amarelo', subtitle: 'Cultivar doce amarelo-ouro', colors: { primary: '#eab220', secondary: '#f4ce56', accent: '#3e7826' } },
  ],
  'produce-chili': [
    { id: 'red-malagueta', label: 'Pimenta Malagueta / Chili', subtitle: 'Curva afunilada escarlate brilhante (CryoFall)', colors: { primary: '#d41a18', secondary: '#ee5c3c', accent: '#3c7a24' } },
    { id: 'green-jalapeno', label: 'Pimenta Jalapeño Verde', subtitle: 'Carnuda verde-esmeralda', colors: { primary: '#347c26', secondary: '#8cc056', accent: '#2a5e1e' } },
    { id: 'habanero-gold', label: 'Pimenta Habanero Laranja', subtitle: 'Lanterna lobada âmbar picante', colors: { primary: '#ee6e14', secondary: '#f4a242', accent: '#3c7424' } },
  ],
  'produce-carrot': [
    { id: 'nantes-orange', label: 'Cenoura Clássica', subtitle: 'Raiz cônica anelada com tufo verde cortado', colors: { primary: '#e46c18', secondary: '#f29a3c', accent: '#42842a' } },
    { id: 'purple-carrot', label: 'Cenoura Roxa Ancestral', subtitle: 'Casca púrpura com miolo alaranjado', colors: { primary: '#5e2458', secondary: '#e87e24', accent: '#428028' } },
    { id: 'turnip-white', label: 'Nabo / Pastinaca (Valheim)', subtitle: 'Raiz creme com ombro lilás', colors: { primary: '#e8e0c8', secondary: '#f4efe0', accent: '#6c3876' } },
  ],
  'produce-potato': [
    { id: 'russet-potato', label: 'Batata Inglesa (Rust / PZ)', subtitle: 'Tubérculo orgânico terroso com olhos sutis', colors: { primary: '#b48c56', secondary: '#efe4b8', accent: '#6c5030' } },
    { id: 'purple-sweet-potato', label: 'Batata-Doce Roxa', subtitle: 'Alongada vinho-roxa com polpa creme', colors: { primary: '#8e2c52', secondary: '#f0e2be', accent: '#5e2238' } },
    { id: 'cassava-root', label: 'Mandioca / Aipim (Green Hell)', subtitle: 'Raiz cilíndrica marrom fibrosa de interior branco', colors: { primary: '#6c462c', secondary: '#f4f0e4', accent: '#4c321e' } },
  ],
  'produce-onion-garlic': [
    { id: 'yellow-onion', label: 'Cebola Dourada', subtitle: 'Bulbo acobreado com anéis concêntricos ao cortar', colors: { primary: '#c88c38', secondary: '#f2ebd6', accent: '#628634' } },
    { id: 'red-onion', label: 'Cebola Roxa', subtitle: 'Anéis magenta-brancos marcantes', colors: { primary: '#7a224a', secondary: '#eed8e2', accent: '#567c2c' } },
    { id: 'white-garlic', label: 'Cabeça de Alho', subtitle: 'Bulbo lobado em 8 dentes com haste seca', colors: { primary: '#ece4d8', secondary: '#f6f0e4', accent: '#b4949c' } },
  ],
  'produce-wheat-sheaf': [
    { id: 'golden-wheat', label: 'Feixe de Trigo (Rust / CryoFall)', subtitle: 'Espigas douradas amarradas com barbante', colors: { primary: '#d8ae42', secondary: '#ecc862', accent: '#8c6232' } },
    { id: 'barley-valheim', label: 'Feixe de Cevada (Valheim)', subtitle: 'Espigas claras com aristas longas', colors: { primary: '#cfb868', secondary: '#e4d48c', accent: '#7c582e' } },
    { id: 'paddy-rice', label: 'Feixe de Arroz (CryoFall)', subtitle: 'Panículas arqueadas palha-ouro', colors: { primary: '#c4b65c', secondary: '#e8e0a4', accent: '#6c542c' } },
  ],
  'produce-brazil-nut': [
    { id: 'amazon-ourico', label: 'Ouriço de Castanha-do-Brasil', subtitle: 'Cápsula lenhosa esférica rachada com castanhas (Green Hell)', colors: { primary: '#5c3c24', secondary: '#e8dcc0', accent: '#3e2614' } },
    { id: 'araucaria-pinhao', label: 'Pinha & Pinhão (Araucária)', subtitle: 'Sementes triangulares marrom-avermelhadas do Sul', colors: { primary: '#7a3820', secondary: '#ebdcb8', accent: '#4a2614' } },
    { id: 'walnut-shell', label: 'Noz Europeia', subtitle: 'Casca sulcada bipartida revelando miolo', colors: { primary: '#8e6438', secondary: '#dcc290', accent: '#563a1e' } },
  ],
  'produce-mushroom': [
    { id: 'bolete', label: 'Boleto / Penny Bun (CryoFall)', subtitle: 'Chapéu castanho-avelã maciço e caule creme', colors: { primary: '#8c5228', secondary: '#e8dcc4', accent: '#6a3c1c' } },
    { id: 'amanita', label: 'Amanita / Fly Agaric (Tóxico)', subtitle: 'Chapéu vermelho-vivo com pintas brancas clássicas', colors: { primary: '#cc241c', secondary: '#f2ece2', accent: '#f6f4f0' } },
    { id: 'chanterelle', label: 'Cantarelo Dourado', subtitle: 'Funil ondulado amarelo-damasco com pregas', colors: { primary: '#e4a222', secondary: '#f2c85c', accent: '#c88018' } },
    { id: 'shiitake', label: 'Shiitake (Enshrouded)', subtitle: 'Chapéu marrom-escuro rachado com lamelas creme', colors: { primary: '#5c3824', secondary: '#e4d8c4', accent: '#c4a882' } },
    { id: 'bioluminescent', label: 'Cogumelo Azul (Green Hell / Valheim)', subtitle: 'Indigo Leptonia / Magecap azul-ciano luminoso', colors: { primary: '#2c8ee8', secondary: '#96d8f8', accent: '#4ce4ff' } },
    { id: 'morel', label: 'Morchella (Morel)', subtitle: 'Chapéu cônico favo-de-mel castanho', colors: { primary: '#6e5034', secondary: '#dfd4be', accent: '#4a3420' } },
  ],
};

function makeProducePreset(
  variant: ProduceVariant,
  label: string,
  subtitle: string,
  seedCode: string,
  width: number,
  height: number,
  depth: number,
  formFactor: number,
  accentFactor: number,
  detailCount: number,
  surfaceRoughness: number,
  defaultPresentation: ProducePresentation = 'whole',
): NaturePropPresetMeta {
  const firstSub = PRODUCE_SUBTYPES[variant][0]!;
  const colors = firstSub.colors!;
  return {
    variant,
    category: 'produce',
    label,
    subtitle,
    seed: `FG-PROD-${seedCode}`,
    parameters: {
      variant,
      subType: firstSub.id,
      presentation: defaultPresentation,
      ripeness: 'ripe',
      width,
      height,
      depth,
      irregularity: 0.22,
      formFactor,
      accentFactor,
      detailCount,
      primaryColor: colors.primary,
      secondaryColor: colors.secondary,
      accentColor: colors.accent,
      surfaceRoughness,
    },
  };
}

export const PRODUCE_PRESETS: Record<ProduceVariant, NaturePropPresetMeta> = {
  // Temperate & Mediterranean (12)
  'produce-apple': makeProducePreset('produce-apple', 'Maçã', 'Fruto solto (Gala, Verde, Dourada) — inteiro, cortado ou trio', 'APPLE', 0.34, 0.34, 0.34, 0.56, 0.80, 3, 0.38),
  'produce-pear': makeProducePreset('produce-pear', 'Pera', 'Piriforme solta (Williams, Vermelha, Bosc)', 'PEAR', 0.30, 0.42, 0.30, 0.68, 0.78, 3, 0.48),
  'produce-peach': makeProducePreset('produce-peach', 'Pêssego & Damasco', 'Drupa aveludada sulcada com caroço central ao cortar', 'PEACH', 0.34, 0.33, 0.34, 0.52, 0.72, 3, 0.74),
  'produce-orange': makeProducePreset('produce-orange', 'Laranja & Tangerina', 'Cítrico poroso com 10 gomos radiais ao cortar', 'ORANG', 0.34, 0.34, 0.34, 0.50, 0.75, 3, 0.56),
  'produce-lemon': makeProducePreset('produce-lemon', 'Limão', 'Siciliano, Tahiti ou Cravo com mamilo apical e gomos', 'LEMON', 0.28, 0.38, 0.28, 0.70, 0.75, 3, 0.54),
  'produce-cherry': makeProducePreset('produce-cherry', 'Cereja', 'Par lustroso unido por cabinhos em V ou punhado', 'CHERY', 0.30, 0.34, 0.26, 0.50, 0.90, 5, 0.28, 'cluster'),
  'produce-pomegranate': makeProducePreset('produce-pomegranate', 'Romã', 'Globo coroado revelando sementes rubi no corte', 'POMGR', 0.36, 0.38, 0.36, 0.54, 0.85, 2, 0.58),
  'produce-fig': makeProducePreset('produce-fig', 'Figo', 'Gota mediterrânea com miolo carmesim semeado', 'FIG', 0.28, 0.36, 0.28, 0.66, 0.72, 3, 0.62),
  'produce-grape': makeProducePreset('produce-grape', 'Uva (Cacho)', 'Cacho cônico de bagos solto para mesa ou loot', 'GRAPE', 0.36, 0.44, 0.34, 0.62, 0.82, 8, 0.36, 'cluster'),
  'produce-persimmon': makeProducePreset('produce-persimmon', 'Caqui', 'Fruto achatado laranja com cálice verde tetralobado', 'PERSM', 0.36, 0.28, 0.36, 0.42, 0.86, 3, 0.36),
  'produce-strawberry': makeProducePreset('produce-strawberry', 'Morango', 'Coração rubi com aquênios 3D e sépalas estreladas', 'STRWB', 0.28, 0.32, 0.28, 0.62, 0.88, 5, 0.42),
  'produce-plum': makeProducePreset('produce-plum', 'Ameixa', 'Drupa roxa ou dourada com pruína e caroço', 'PLUM', 0.30, 0.34, 0.30, 0.56, 0.72, 3, 0.46),

  // Tropical, Brazilian & Asian (20)
  'produce-cashew': makeProducePreset('produce-cashew', 'Caju', 'Pedúnculo suculento coroado pela castanha curva', 'CASHW', 0.30, 0.44, 0.30, 0.66, 0.92, 3, 0.38),
  'produce-mango': makeProducePreset('produce-mango', 'Manga', 'Fruto tropical assimétrico com caroço achatado ao cortar', 'MANGO', 0.32, 0.42, 0.28, 0.68, 0.76, 2, 0.42),
  'produce-acai': makeProducePreset('produce-acai', 'Açaí', 'Bagas amazônicas roxas em cacho ou punhado', 'ACAI', 0.34, 0.38, 0.34, 0.52, 0.82, 10, 0.32, 'cluster'),
  'produce-cocoa': makeProducePreset('produce-cocoa', 'Cacau', 'Vagem 10-sulcada revelando amêndoas brancas ao abrir', 'COCOA', 0.32, 0.50, 0.32, 0.74, 0.84, 2, 0.64),
  'produce-cupuacu': makeProducePreset('produce-cupuacu', 'Cupuaçu', 'Cápsula aveludada amazônica com polpa cremosa', 'CUPUA', 0.36, 0.52, 0.36, 0.72, 0.80, 2, 0.84),
  'produce-pequi': makeProducePreset('produce-pequi', 'Pequi', 'Fruto do Cerrado revelando caroço amarelo-ouro vivo', 'PEQUI', 0.34, 0.32, 0.34, 0.50, 0.82, 3, 0.68),
  'produce-jabuticaba': makeProducePreset('produce-jabuticaba', 'Jabuticaba', 'Bagas negras brilhantes com polpa translúcida', 'JABUT', 0.30, 0.28, 0.30, 0.48, 0.74, 8, 0.28, 'cluster'),
  'produce-pitanga': makeProducePreset('produce-pitanga', 'Pitanga', 'Drupa brasileira de 8 gomos fundos escarlate', 'PITNG', 0.32, 0.28, 0.32, 0.46, 0.80, 5, 0.34),
  'produce-guava': makeProducePreset('produce-guava', 'Goiaba', 'Fruto coroado com polpa rosa-coral e anel de sementes', 'GUAVA', 0.32, 0.36, 0.32, 0.58, 0.82, 3, 0.56),
  'produce-passionfruit': makeProducePreset('produce-passionfruit', 'Maracujá', 'Esfera ouro/roxa com polpa âmbar e sementes pretas', 'MARAC', 0.34, 0.36, 0.34, 0.54, 0.85, 3, 0.42),
  'produce-starfruit': makeProducePreset('produce-starfruit', 'Carambola', 'Prisma de 5 pontas formando estrela nítida no corte', 'STARF', 0.32, 0.44, 0.32, 0.68, 0.82, 2, 0.36),
  'produce-dragonfruit': makeProducePreset('produce-dragonfruit', 'Pitaya', 'Casca magenta com escamas flamejantes e polpa pontilhada', 'PITAY', 0.34, 0.44, 0.34, 0.64, 0.90, 2, 0.54),
  'produce-avocado': makeProducePreset('produce-avocado', 'Abacate', 'Periforme escuro revelando polpa manteiga e caroço redondo', 'AVOCA', 0.32, 0.44, 0.32, 0.68, 0.88, 2, 0.66, 'halved'),
  'produce-pineapple': makeProducePreset('produce-pineapple', 'Abacaxi', 'Sincarpo escamoso dourado com coroa foliar espinhosa', 'PINEA', 0.38, 0.62, 0.38, 0.72, 0.92, 2, 0.66),
  'produce-banana': makeProducePreset('produce-banana', 'Banana (Unidade / Penca)', 'Crescente 5-arestas individual ou penca cheia', 'BANAN', 0.42, 0.34, 0.34, 0.64, 0.80, 6, 0.56, 'cluster'),
  'produce-coconut': makeProducePreset('produce-coconut', 'Coco', 'Coco verde ou seco fibroso revelando polpa branca oca', 'COCON', 0.38, 0.40, 0.38, 0.54, 0.84, 3, 0.68),
  'produce-papaya': makeProducePreset('produce-papaya', 'Mamão', 'Alongado alaranjado com cavidade repleta de sementes pretas', 'PAPAY', 0.34, 0.54, 0.34, 0.74, 0.88, 2, 0.46),
  'produce-watermelon': makeProducePreset('produce-watermelon', 'Melancia & Melão', 'Grande fruto rajado ou fatia rubi com sementes', 'WMELN', 0.52, 0.44, 0.46, 0.58, 0.86, 2, 0.52),
  'produce-durian': makeProducePreset('produce-durian', 'Durião', 'Fruto espinhoso de CryoFall / Don’t Starve com gomos creme', 'DURIA', 0.40, 0.48, 0.40, 0.62, 0.92, 2, 0.76),
  'produce-lychee': makeProducePreset('produce-lychee', 'Lichia & Rambutan', 'Fruto asiático tuberculado ou peludo com polpa pérola', 'LYCHE', 0.30, 0.32, 0.30, 0.52, 0.86, 5, 0.60),

  // Berries, Desert & Survival (6)
  'produce-survival-berry': makeProducePreset('produce-survival-berry', 'Berries de Survival', '7 cores de Rust / CryoFall / Valheim / ARK para chás e loot', 'BERRY', 0.30, 0.28, 0.30, 0.50, 0.84, 8, 0.36, 'cluster'),
  'produce-guarana': makeProducePreset('produce-guarana', 'Guaraná', 'Fruto amazônico/survival aberto com arilo branco e "olho" preto', 'GUARA', 0.30, 0.32, 0.30, 0.52, 0.90, 6, 0.38, 'cluster'),
  'produce-date': makeProducePreset('produce-date', 'Tâmara (Oásis)', 'Drupas alongadas âmbar de deserto em cacho ou soltas', 'DATE', 0.28, 0.34, 0.28, 0.68, 0.78, 7, 0.48, 'cluster'),
  'produce-prickly-pear': makeProducePreset('produce-prickly-pear', 'Figo-da-Índia (Tuna)', 'Fruto de cacto árido fúcsia ou âmbar com aréolas', 'TUNA', 0.30, 0.38, 0.30, 0.64, 0.82, 3, 0.62),
  'produce-breadfruit': makeProducePreset('produce-breadfruit', 'Fruta-Pão', 'Globo escamoso do Pacífico / Vintage Story de polpa clara', 'BREAD', 0.42, 0.44, 0.42, 0.54, 0.78, 2, 0.72),
  'produce-soursop': makeProducePreset('produce-soursop', 'Graviola / Pinha', 'Guanabana (Green Hell) espinhosa ou pinha escamosa', 'SOURS', 0.36, 0.48, 0.36, 0.68, 0.88, 2, 0.68),

  // Harvested Crops, Nuts & Fungi (10)
  'produce-pumpkin': makeProducePreset('produce-pumpkin', 'Abóbora & Moranga', '10 gomos profundos (Rust / Valheim) com cabo lenhoso', 'PUMPK', 0.52, 0.42, 0.52, 0.46, 0.86, 3, 0.60),
  'produce-corn-cob': makeProducePreset('produce-corn-cob', 'Espiga de Milho', 'Espiga colhida com fileiras de grãos e palha aberta', 'CORN', 0.30, 0.52, 0.30, 0.76, 0.86, 3, 0.50),
  'produce-tomato': makeProducePreset('produce-tomato', 'Tomate Colhido', 'Tomate brilhante com cálice estrelado ou cacho na rama', 'TOMAT', 0.34, 0.30, 0.34, 0.46, 0.84, 4, 0.32),
  'produce-chili': makeProducePreset('produce-chili', 'Pimenta Chili / Malagueta', 'Pimenta curva brilhante (CryoFall / Don’t Starve)', 'CHILI', 0.28, 0.40, 0.24, 0.74, 0.84, 5, 0.32),
  'produce-carrot': makeProducePreset('produce-carrot', 'Cenoura & Nabo', 'Raiz colhida com anéis e tufo foliar aparado', 'CARRT', 0.30, 0.48, 0.30, 0.78, 0.84, 4, 0.66),
  'produce-potato': makeProducePreset('produce-potato', 'Batata & Mandioca', 'Tubérculo orgânico (Batata, Batata-Doce ou Mandioca)', 'POTAT', 0.36, 0.28, 0.30, 0.60, 0.70, 5, 0.82),
  'produce-onion-garlic': makeProducePreset('produce-onion-garlic', 'Cebola & Alho', 'Bulbo papirado com anéis ou cabeça de alho lobada', 'ONION', 0.34, 0.36, 0.34, 0.54, 0.82, 3, 0.64),
  'produce-wheat-sheaf': makeProducePreset('produce-wheat-sheaf', 'Feixe de Trigo / Grãos', 'Espigas de Trigo, Cevada ou Arroz atadas para colheita', 'WHEAT', 0.36, 0.62, 0.36, 0.72, 0.88, 7, 0.78, 'cluster'),
  'produce-brazil-nut': makeProducePreset('produce-brazil-nut', 'Castanha, Pinhão & Noz', 'Ouriço amazônico (Green Hell), pinhão ou noz aberta', 'BNUT', 0.38, 0.36, 0.38, 0.54, 0.86, 5, 0.84),
  'produce-mushroom': makeProducePreset('produce-mushroom', 'Cogumelo Colhido', 'Boleto, Amanita, Cantarelo, Shiitake, Azul Luminoso ou Morel', 'MUSH', 0.34, 0.38, 0.34, 0.58, 0.84, 5, 0.56),
};
