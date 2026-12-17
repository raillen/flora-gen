import * as Three from 'three';
import { downloadBlob } from '../../export/download';
import { createNaturePropAsset } from '../../generators/props/nature-prop-mesh';
import type { NaturePropAsset } from '../../generators/props/nature-prop-mesh';
import { createParameterLockStore, createRecipeHistory } from '../../model/assets/history';
import { formatMigrationStatus, migrateAndParseNaturePropRecipe } from '../../model/assets/recipe-schema';
import {
  NATURE_PROP_CATEGORY_META,
  NATURE_PROP_PRESETS,
  V180_ALCHEMICAL_HERBS,
  V180_GLOBAL_FLOWERS,
  V180_GLOBAL_VEGETABLES_PANCS,
  V180_GRAINS_INDUSTRIAL,
  V180_LEGUMES,
  V180_MEDICINAL_HERBS,
  VINE_SUPPORT_OPTIONS,
  createNaturePropRecipe,
  getNaturePropSubtypes,
} from '../../model/assets/nature-prop';
import {
  PRODUCE_PRESENTATION_OPTIONS,
  PRODUCE_RIPENESS_OPTIONS,
  PRODUCE_SECTION_GROUPS,
} from '../../model/assets/nature-prop-catalog-produce';
import type {
  NaturePropCategory,
  NaturePropRecipe,
  NaturePropStyle,
  NaturePropVariant,
  ProducePresentation,
  ProduceRipeness,
  PropMeshSlot,
  VineSupportMode,
} from '../../model/assets/nature-prop';
import { styleNames } from '../../model/assets/vegetation-style';
import { createNaturePropTextureBundle } from '../../rendering/props/prop-pbr';
import type { ManagedPropTextureBundle } from '../../rendering/props/prop-pbr';
import {
  buildMaterialsZipBundle,
  MATERIAL_SLOT_META,
  MaterialOverrideManager,
} from '../../rendering/vegetation/material-overrides';
import type { MaterialSlotId, StudioMaterialSnapshot } from '../../rendering/vegetation/material-overrides';
import { createTreeViewport } from '../../rendering/vegetation/tree-viewport';
import { createArchiveModal } from '../vegetation/archive-modal';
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
} from '../vegetation/lab-shared';
import type { ShaderOptionItem } from '../vegetation/lab-shared';
import { createMaterialStudioModal } from '../vegetation/material-studio';
import { bindNatureExports } from '../vegetation/nature-exports';
import {
  ORCHARD_TREE_CARDS,
  createOrchardCardArtSvg,
  generateOrchardThumbnailAsset,
} from '../vegetation/orchard-catalog';
import { bindPresetThumbnails } from '../vegetation/preset-thumbnails';
import { bindNumericSliders } from '../vegetation/vegetation-style-controls';

const PROP_SHADER_ITEMS: readonly ShaderOptionItem[] = [
  { value: 'stylized', label: 'PBR Estúdio', description: 'Texturas procedurais 5-canais com relevo e iluminação realista' },
  { value: 'cartoon', label: 'Cartoon Cozy', description: 'Cores limpas e superfícies suaves estilizadas' },
];

const PROP_CATEGORY_SWATCHES: Record<
  NaturePropCategory,
  {
    readonly title: string;
    readonly hint: string;
    readonly options: readonly (readonly [hex: string, label: string])[];
  }
> = {
  flowers: {
    title: 'Cor principal (flores e folhagens)',
    hint: 'Personalize a tonalidade das pétalas, brácteas tropicais ou folhagens ornamentais.',
    options: [
      ['#f5b81d', 'Amarelo Girassol'],
      ['#d62839', 'Vermelho Hibisco'],
      ['#f7f6f0', 'Branco Orquídea'],
      ['#eb4d84', 'Rosa Bromélia'],
      ['#b448c8', 'Púrpura Cattleya'],
      ['#ec6c14', 'Laranja Strelitzia'],
      ['#246632', 'Verde Monstera'],
      ['#4c808e', 'Azul Agave'],
    ],
  },
  grasses: {
    title: 'Tom da folhagem',
    hint: 'Varie entre verde fresco, pasto seco e tons ornamentais.',
    options: [
      ['#5b9436', 'Verde Gramado'],
      ['#729c3f', 'Campina Fresca'],
      ['#4b7c42', 'Taboa Brejo'],
      ['#859b5c', 'Capim-dos-Pampas'],
      ['#a89d58', 'Trigo Dourado'],
      ['#b89b52', 'Palha Seca'],
      ['#3d6938', 'Esmeralda Densa'],
      ['#688c6a', 'Azul-Glauco'],
    ],
  },
  'wild-flora': {
    title: 'Paleta silvestre',
    hint: 'Alterne tons naturais de cogumelos, samambaias e musgos.',
    options: [
      ['#c9382b', 'Vermelho Amanita'],
      ['#4b8539', 'Verde Samambaia'],
      ['#3f7a49', 'Verde Cacto'],
      ['#6e5641', 'Casca Tronco'],
      ['#a8682c', 'Folhas Outono'],
      ['#d6943c', 'Âmbar Floresta'],
      ['#8c5a38', 'Castanho Galho'],
      ['#427a58', 'Vitória Silvestre'],
    ],
  },
  vegetables: {
    title: 'Paleta da horta',
    hint: 'Altere a cor principal da folhagem ou hortaliça em destaque.',
    options: [
      ['#4d8832', 'Verde Horta'],
      ['#d93426', 'Tomate Maduro'],
      ['#e57a24', 'Cenoura Viva'],
      ['#643478', 'Berinjela Roxa'],
      ['#5fa13c', 'Alface Crespa'],
      ['#3e7a48', 'Brócolis Fresco'],
      ['#e8c43a', 'Milho Dourado'],
      ['#a62e4b', 'Beterraba Rubi'],
    ],
  },
  fruits: {
    title: 'Cor dos frutos',
    hint: 'Explore cultivares e estágios de maturação de cada frutífera.',
    options: [
      ['#491d64', 'Uva Bordô'],
      ['#8ab836', 'Uva Niágara'],
      ['#ebb822', 'Banana & Maracujá'],
      ['#d61e26', 'Morango & Romã'],
      ['#225e26', 'Melancia & Abacate'],
      ['#db961a', 'Abacaxi & Mamão'],
      ['#d41c68', 'Pitaya Magenta'],
      ['#2d4278', 'Mirtilo Índigo'],
    ],
  },
  herbs: {
    title: 'Paleta aromática e medicinal',
    hint: 'Explore tonalidades de folhagens culinárias, chás, ervas prateadas e especiarias.',
    options: [
      ['#34832c', 'Manjericão Genovês'],
      ['#56214c', 'Manjericão Roxo'],
      ['#3d6b42', 'Alecrim e Tomilho'],
      ['#458432', 'Camomila e Melissa'],
      ['#4e8c32', 'Capim-Limão'],
      ['#2b642c', 'Louro Aromático'],
      ['#6c8c78', 'Sálvia Prateada'],
      ['#3a7e2e', 'Gengibre e Cúrcuma'],
    ],
  },
  vines: {
    title: 'Paleta da trepadeira',
    hint: 'Altere a cor da folhagem principal e explore os 4 modos de suporte acima (Muro, Arco, Pendente, Rasteiro).',
    options: [
      ['#2d6826', 'Verde Hera'],
      ['#4b8e2e', 'Kudzu Vivo'],
      ['#467c32', 'Folha Glicínia'],
      ['#3b722c', 'Ramo Lúpulo'],
      ['#d6187c', 'Bougainvillea'],
      ['#f26a18', 'Cipó-de-São-João'],
      ['#9872dc', 'Glicínia Lilás'],
      ['#5c8452', 'Colar-de-Pérolas'],
    ],
  },
  produce: {
    title: 'Cor da casca / fruto',
    hint: 'Ajuste o tom externo da casca ou use os controles de Maturação (Verde → Podre) acima.',
    options: [
      ['#c82428', 'Vermelho Rubi'],
      ['#ec7c16', 'Laranja Cítrico'],
      ['#ecc828', 'Amarelo Tropical'],
      ['#62a428', 'Verde Fresco'],
      ['#56246e', 'Roxo Açaí / Uva'],
      ['#d62872', 'Magenta Pitaya'],
      ['#784826', 'Castanho Casca'],
      ['#5a5634', 'Oliva / Podre'],
    ],
  },
};

function getStyleDisplayLabel(style: NaturePropStyle): string {
  return style === 'stylized' ? 'PBR Estúdio' : styleNames[style];
}

function propCardPlaceholderSvg(variant: NaturePropVariant): string {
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

function createFieldMarkup(
  key: string,
  label: string,
  min: number,
  max: number,
  step: number,
  value: number,
): string {
  return `<label class="param-row">
    <span class="param-label">${label}</span>
    <input id="prop-${key}" data-lock-key="${key}" type="number" min="${min}" max="${max}" step="${step}" value="${value}">
  </label>`;
}

function createPropLabMarkup(category: NaturePropCategory): string {
  const meta = NATURE_PROP_CATEGORY_META[category];
  const defaultPreset = NATURE_PROP_PRESETS[meta.defaultVariant];

  const renderVariantCards = (variants: readonly NaturePropVariant[]): string =>
    variants
      .map(variant => {
        const preset = NATURE_PROP_PRESETS[variant];
        return `<button type="button" class="nature-preset-card" data-model="${variant}" title="${preset.subtitle}">
        ${propCardPlaceholderSvg(variant)}
        <span>${preset.label}</span>
      </button>`;
      })
      .join('');

  const catalogButtons = renderVariantCards(meta.variants);

  let catalogMarkup: string;
  if (category === 'fruits') {
    const totalFruitsCount = meta.variants.length + ORCHARD_TREE_CARDS.length;
    catalogMarkup = `<div id="prop-catalog-filters" class="catalog-filter-bar" role="group" aria-label="Filtrar frutíferas por grupo">
        <button type="button" class="catalog-filter-btn is-active" data-prop-filter="all" aria-pressed="true">Todas (${totalFruitsCount})</button>
        <button type="button" class="catalog-filter-btn" data-prop-filter="fruit-plants" aria-pressed="false">Plantas e Trepadeiras (${meta.variants.length})</button>
        <button type="button" class="catalog-filter-btn" data-prop-filter="orchard" aria-pressed="false">Árvores de Pomar (${ORCHARD_TREE_CARDS.length})</button>
      </div>
      <div id="prop-catalog" class="catalog-sections">
        <section class="catalog-section" data-section-family="fruit-plants">
          <div class="catalog-section-head">
            <span>Plantas, Trepadeiras e Exóticas</span>
            <span class="catalog-section-count">${meta.variants.length}</span>
          </div>
          <div class="nature-catalog">${catalogButtons}</div>
        </section>
        <section class="catalog-section" data-section-family="orchard">
          <div class="catalog-section-head">
            <span>Árvores de Pomar</span>
            <span class="catalog-section-count">${ORCHARD_TREE_CARDS.length}</span>
          </div>
          <div class="nature-catalog">
            ${ORCHARD_TREE_CARDS.map(
              card => `<button type="button" class="nature-preset-card" data-orchard-tree="${card.id}" title="${card.subtitle}">
                ${createOrchardCardArtSvg(card)}
                <span>${card.name}</span>
              </button>`,
            ).join('')}
          </div>
        </section>
      </div>`;
  } else if (category === 'flowers') {
    const classicFlowers: readonly NaturePropVariant[] = ['daisy', 'tulip', 'sunflower', 'rose', 'lily'];
    const tropicalFlowers: readonly NaturePropVariant[] = [
      'orchid',
      'hibiscus',
      'bromeliad',
      'bird-of-paradise',
      'heliconia',
    ];
    const ornamentalFoliages: readonly NaturePropVariant[] = [
      'monstera',
      'snake-plant',
      'aloe-vera',
      'agave',
      'echeveria',
      'sempervivum',
      'sedum',
      'ornamental-bamboo',
    ];
    const globalFlowers: readonly NaturePropVariant[] = [...V180_GLOBAL_FLOWERS];
    catalogMarkup = `<div id="prop-catalog-filters" class="catalog-filter-bar" role="group" aria-label="Filtrar flores e ornamentais por grupo">
        <button type="button" class="catalog-filter-btn is-active" data-prop-filter="all" aria-pressed="true">Todas (${meta.variants.length})</button>
        <button type="button" class="catalog-filter-btn" data-prop-filter="classic-flowers" aria-pressed="false">Clássicas (${classicFlowers.length})</button>
        <button type="button" class="catalog-filter-btn" data-prop-filter="tropical-flowers" aria-pressed="false">Tropicais (${tropicalFlowers.length})</button>
        <button type="button" class="catalog-filter-btn" data-prop-filter="ornamental-foliage" aria-pressed="false">Suculentas (${ornamentalFoliages.length})</button>
        <button type="button" class="catalog-filter-btn" data-prop-filter="global-flowers" aria-pressed="false">Globais (${globalFlowers.length})</button>
      </div>
      <div id="prop-catalog" class="catalog-sections">
        <section class="catalog-section" data-section-family="classic-flowers">
          <div class="catalog-section-head">
            <span>Flores Clássicas</span>
            <span class="catalog-section-count">${classicFlowers.length}</span>
          </div>
          <div class="nature-catalog">${renderVariantCards(classicFlowers)}</div>
        </section>
        <section class="catalog-section" data-section-family="tropical-flowers">
          <div class="catalog-section-head">
            <span>Flores Tropicais</span>
            <span class="catalog-section-count">${tropicalFlowers.length}</span>
          </div>
          <div class="nature-catalog">${renderVariantCards(tropicalFlowers)}</div>
        </section>
        <section class="catalog-section" data-section-family="ornamental-foliage">
          <div class="catalog-section-head">
            <span>Folhagens e Suculentas</span>
            <span class="catalog-section-count">${ornamentalFoliages.length}</span>
          </div>
          <div class="nature-catalog">${renderVariantCards(ornamentalFoliages)}</div>
        </section>
        <section class="catalog-section" data-section-family="global-flowers">
          <div class="catalog-section-head">
            <span>Ornamentais &amp; Flores Globais</span>
            <span class="catalog-section-count">${globalFlowers.length}</span>
          </div>
          <div class="nature-catalog">${renderVariantCards(globalFlowers)}</div>
        </section>
      </div>`;
  } else if (category === 'herbs') {
    const culinaryHerbs: readonly NaturePropVariant[] = [
      'basil',
      'rosemary',
      'mint',
      'parsley',
      'coriander',
      'lavender',
    ];
    const medicinalHerbs: readonly NaturePropVariant[] = [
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
      ...V180_MEDICINAL_HERBS,
    ];
    const alchemicalHerbs: readonly NaturePropVariant[] = [...V180_ALCHEMICAL_HERBS];
    catalogMarkup = `<div id="prop-catalog-filters" class="catalog-filter-bar" role="group" aria-label="Filtrar ervas por grupo">
        <button type="button" class="catalog-filter-btn is-active" data-prop-filter="all" aria-pressed="true">Todas (${meta.variants.length})</button>
        <button type="button" class="catalog-filter-btn" data-prop-filter="culinary-herbs" aria-pressed="false">Culinárias (${culinaryHerbs.length})</button>
        <button type="button" class="catalog-filter-btn" data-prop-filter="medicinal-herbs" aria-pressed="false">Medicinais (${medicinalHerbs.length})</button>
        <button type="button" class="catalog-filter-btn" data-prop-filter="alchemical-herbs" aria-pressed="false">Alquímicas (${alchemicalHerbs.length})</button>
      </div>
      <div id="prop-catalog" class="catalog-sections">
        <section class="catalog-section" data-section-family="culinary-herbs">
          <div class="catalog-section-head">
            <span>Ervas e Temperos</span>
            <span class="catalog-section-count">${culinaryHerbs.length}</span>
          </div>
          <div class="nature-catalog">${renderVariantCards(culinaryHerbs)}</div>
        </section>
        <section class="catalog-section" data-section-family="medicinal-herbs">
          <div class="catalog-section-head">
            <span>Medicinais, Chás e Especiarias</span>
            <span class="catalog-section-count">${medicinalHerbs.length}</span>
          </div>
          <div class="nature-catalog">${renderVariantCards(medicinalHerbs)}</div>
        </section>
        <section class="catalog-section" data-section-family="alchemical-herbs">
          <div class="catalog-section-head">
            <span>Ervas Alquímicas &amp; Sobrevivência</span>
            <span class="catalog-section-count">${alchemicalHerbs.length}</span>
          </div>
          <div class="nature-catalog">${renderVariantCards(alchemicalHerbs)}</div>
        </section>
      </div>`;
  } else if (category === 'vegetables') {
    const classicVegetables: readonly NaturePropVariant[] = [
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
    ];
    const complementaryVegetables: readonly NaturePropVariant[] = [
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
    ];
    const legumesGroup: readonly NaturePropVariant[] = [...V180_LEGUMES];
    const grainsIndustrialGroup: readonly NaturePropVariant[] = [...V180_GRAINS_INDUSTRIAL];
    const globalPancsGroup: readonly NaturePropVariant[] = [...V180_GLOBAL_VEGETABLES_PANCS];
    catalogMarkup = `<div id="prop-catalog-filters" class="catalog-filter-bar" role="group" aria-label="Filtrar hortaliças por grupo">
        <button type="button" class="catalog-filter-btn is-active" data-prop-filter="all" aria-pressed="true">Todas (${meta.variants.length})</button>
        <button type="button" class="catalog-filter-btn" data-prop-filter="classic-vegetables" aria-pressed="false">Clássica (${classicVegetables.length})</button>
        <button type="button" class="catalog-filter-btn" data-prop-filter="complementary-vegetables" aria-pressed="false">Hortaliças (${complementaryVegetables.length})</button>
        <button type="button" class="catalog-filter-btn" data-prop-filter="legumes" aria-pressed="false">Leguminosas (${legumesGroup.length})</button>
        <button type="button" class="catalog-filter-btn" data-prop-filter="grains-industrial" aria-pressed="false">Grãos &amp; Fibra (${grainsIndustrialGroup.length})</button>
        <button type="button" class="catalog-filter-btn" data-prop-filter="global-pancs" aria-pressed="false">PANCs &amp; Globais (${globalPancsGroup.length})</button>
      </div>
      <div id="prop-catalog" class="catalog-sections">
        <section class="catalog-section" data-section-family="classic-vegetables">
          <div class="catalog-section-head">
            <span>Horta Clássica</span>
            <span class="catalog-section-count">${classicVegetables.length}</span>
          </div>
          <div class="nature-catalog">${renderVariantCards(classicVegetables)}</div>
        </section>
        <section class="catalog-section" data-section-family="complementary-vegetables">
          <div class="catalog-section-head">
            <span>Hortaliças Complementares</span>
            <span class="catalog-section-count">${complementaryVegetables.length}</span>
          </div>
          <div class="nature-catalog">${renderVariantCards(complementaryVegetables)}</div>
        </section>
        <section class="catalog-section" data-section-family="legumes">
          <div class="catalog-section-head">
            <span>Leguminosas &amp; Vagens</span>
            <span class="catalog-section-count">${legumesGroup.length}</span>
          </div>
          <div class="nature-catalog">${renderVariantCards(legumesGroup)}</div>
        </section>
        <section class="catalog-section" data-section-family="grains-industrial">
          <div class="catalog-section-head">
            <span>Cereais, Grãos &amp; Fibras</span>
            <span class="catalog-section-count">${grainsIndustrialGroup.length}</span>
          </div>
          <div class="nature-catalog">${renderVariantCards(grainsIndustrialGroup)}</div>
        </section>
        <section class="catalog-section" data-section-family="global-pancs">
          <div class="catalog-section-head">
            <span>Cultivos Globais &amp; PANCs</span>
            <span class="catalog-section-count">${globalPancsGroup.length}</span>
          </div>
          <div class="nature-catalog">${renderVariantCards(globalPancsGroup)}</div>
        </section>
      </div>`;
  } else if (category === 'produce') {
    const produceFilterLabels: Record<string, string> = {
      'temperate-mediterranean': 'Temperadas',
      'tropical-global': 'Tropicais',
      'berries-survival': 'Berries',
      'harvest-forage': 'Horta',
    };
    const filterButtons = PRODUCE_SECTION_GROUPS.map(
      group =>
        `<button type="button" class="catalog-filter-btn" data-prop-filter="${group.id}" aria-pressed="false">${produceFilterLabels[group.id] ?? group.label.replace(/[,&].*/, '').trim()} (${group.variants.length})</button>`,
    ).join('');
    const sectionBlocks = PRODUCE_SECTION_GROUPS.map(
      group => `<section class="catalog-section" data-section-family="${group.id}">
          <div class="catalog-section-head">
            <span>${group.label}</span>
            <span class="catalog-section-count">${group.variants.length}</span>
          </div>
          <div class="nature-catalog">${renderVariantCards(group.variants)}</div>
        </section>`,
    ).join('');
    catalogMarkup = `<div id="prop-catalog-filters" class="catalog-filter-bar" role="group" aria-label="Filtrar frutos e colheitas por grupo">
        <button type="button" class="catalog-filter-btn is-active" data-prop-filter="all" aria-pressed="true">Todos (${meta.variants.length})</button>
        ${filterButtons}
      </div>
      <div id="prop-catalog" class="catalog-sections">${sectionBlocks}</div>`;
  } else {
    catalogMarkup = `<div class="nature-catalog">${catalogButtons}</div>`;
  }

  const geometryFields = meta.fields
    .filter(([, , , , , group]) => group === 'geometry')
    .map(([key, label, min, max, step]) => createFieldMarkup(key, label, min, max, step, defaultPreset.parameters[key]))
    .join('');

  const detailFields = meta.fields
    .filter(([, , , , , group]) => group === 'detail')
    .map(([key, label, min, max, step]) => createFieldMarkup(key, label, min, max, step, defaultPreset.parameters[key]))
    .join('');

  const hasWind =
    category === 'flowers' ||
    category === 'grasses' ||
    category === 'wild-flora' ||
    category === 'vegetables' ||
    category === 'fruits' ||
    category === 'herbs' ||
    category === 'vines';
  const swatchMeta = PROP_CATEGORY_SWATCHES[category];
  const categorySwatchesMarkup = `<div class="color-swatch-row">${swatchMeta.options
    .map(
      ([hex, label]) =>
        `<button type="button" class="color-swatch-chip" data-prop-flower-swatch="${hex}" style="background:${hex};" title="${label}" aria-label="${swatchMeta.title}: ${label}"></button>`,
    )
    .join('')}</div>`;

  return `<main class="tree-lab">
    <section class="tree-stage">
      <div class="viewport-hud">
        ${createNatureHeaderMarkup()}
        <div class="viewport-controls">
          ${createNatureCategoryMarkup(category)}
          ${createShaderPopoverMarkup('PBR Estúdio', PROP_SHADER_ITEMS)}
          ${createNatureInspectorOpenMarkup()}
        </div>
      </div>

      <p id="prop-status" class="tree-status-toast" role="status" aria-live="polite" hidden></p>

      <canvas id="prop-canvas" tabindex="0" aria-label="Visualização 3D interativa de ${meta.label}"></canvas>

      <div class="viewport-dock">
        <div class="viewport-toolbar" role="toolbar" aria-label="Ferramentas de câmera e inspeção">
          <button id="nature-zoom-in" type="button" class="viewport-tool" title="Aproximar (+)" aria-label="Aproximar"><i class="ph-bold ph-magnifying-glass-plus" aria-hidden="true"></i></button>
          <button id="nature-zoom-out" type="button" class="viewport-tool" title="Afastar (-)" aria-label="Afastar"><i class="ph-bold ph-magnifying-glass-minus" aria-hidden="true"></i></button>
          <button id="nature-camera-reset" type="button" class="viewport-tool" title="Enquadrar (F)" aria-label="Enquadrar câmera"><i class="ph-bold ph-corners-out" aria-hidden="true"></i></button>
          <span class="toolbar-sep" aria-hidden="true"></span>
          <button id="nature-auto-rotate" type="button" class="viewport-tool" aria-pressed="false" title="Girar automaticamente" aria-label="Girar automaticamente"><i class="ph-bold ph-arrows-clockwise" aria-hidden="true"></i></button>
          <button id="nature-grid" type="button" class="viewport-tool" aria-pressed="true" title="Mostrar/ocultar grade" aria-label="Grade do estúdio"><i class="ph-bold ph-grid-four" aria-hidden="true"></i></button>
          <button id="nature-wireframe" type="button" class="viewport-tool" aria-pressed="false" title="Modo wireframe" aria-label="Wireframe"><i class="ph-bold ph-polygon" aria-hidden="true"></i></button>
        </div>

        <div class="viewport-actions">
          <button id="prop-randomize" type="button" class="studio-button" title="Gerar variação aleatória (respeita travas)">
            <i class="ph-bold ph-shuffle" aria-hidden="true"></i><span>Aleatório</span>
          </button>
          <button id="nature-materials-open" type="button" class="studio-button studio-materials-button" title="Abrir Estúdio de Materiais PBR">
            <i class="ph-bold ph-swatches" aria-hidden="true"></i><span>Materiais</span>
          </button>
          <div class="export-menu">
            <button id="nature-export-open" type="button" class="studio-button studio-button-primary" aria-expanded="false" aria-controls="nature-export-options">
              <span>Arquivo</span><i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </button>
            <div id="nature-export-options" class="export-dropdown" hidden>
              <button type="button" data-menu-action="archive-modal"><i class="ph-bold ph-archive-box" aria-hidden="true"></i> Central de Exportação e Receitas…</button>
              <button type="button" data-menu-action="material-studio"><i class="ph-bold ph-swatches" aria-hidden="true"></i> Estúdio de Materiais PBR (.zip)…</button>
              <div class="dropdown-divider"></div>
              <button id="prop-glb" type="button"><i class="ph-bold ph-cube" aria-hidden="true"></i> Exportar GLB 2.0 (Recomendado)</button>
              <button id="prop-obj" type="button"><i class="ph-bold ph-polygon" aria-hidden="true"></i> Exportar OBJ + MTL (.zip)</button>
              <button id="prop-html" type="button"><i class="ph-bold ph-browser" aria-hidden="true"></i> Exportar Viewer HTML</button>
              <div class="dropdown-divider"></div>
              <button id="prop-json" type="button"><i class="ph-bold ph-download-simple" aria-hidden="true"></i> Salvar receita JSON</button>
              <button id="prop-import-trigger" type="button"><i class="ph-bold ph-upload-simple" aria-hidden="true"></i> Importar receita JSON…</button>
            </div>
          </div>
          <input id="prop-import-file" type="file" accept="application/json,.json" hidden>
        </div>
      </div>
    </section>

    ${createNatureInspectorBackdropMarkup()}

    <aside id="nature-inspector" class="tree-panel" aria-label="Personalização de ${meta.label}">
      <div class="nature-inspector-head">
        <div>
          <p class="nature-eyebrow">FLORA GEN · ${meta.pluralTitle.toUpperCase()}</p>
          <h1>Personalização</h1>
          <p id="prop-active-subtitle" class="nature-subtitle">${defaultPreset.label} · PBR Estúdio</p>
        </div>
        <div class="nature-head-actions">
          <button id="prop-reset" type="button" class="inspector-reset-btn" title="Restaurar padrão do modelo">
            <i class="ph-bold ph-arrow-counter-clockwise" aria-hidden="true"></i><span>Restaurar</span>
          </button>
          ${createNatureInspectorCloseMarkup()}
        </div>
      </div>

      <div class="nature-tabs" role="tablist" aria-label="Seções do inspetor">
        <button type="button" role="tab" aria-selected="true" data-prop-tab="models">
          <i class="ph-bold ph-shapes" aria-hidden="true"></i><span>Modelos</span>
        </button>
        <button type="button" role="tab" aria-selected="false" data-prop-tab="geometry">
          <i class="ph-bold ph-cube" aria-hidden="true"></i><span>Geometria</span>
        </button>
        <button type="button" role="tab" aria-selected="false" data-prop-tab="detail">
          <i class="ph-bold ph-sparkle" aria-hidden="true"></i><span>Detalhes</span>
        </button>
        <button type="button" role="tab" aria-selected="false" data-prop-tab="appearance">
          <i class="ph-bold ph-palette" aria-hidden="true"></i><span>Aparência</span>
        </button>
      </div>

      <form id="prop-form" class="tree-form" novalidate>
        <div class="nature-panel tab-content-stack" data-prop-panel="models">
          ${category === 'vines' ? `<details id="prop-vine-controls" class="nature-card" open>
            <summary class="nature-card-head">
              <span>Modo de Suporte da Trepadeira</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="param-compact">
                <span>Ancoragem &amp; Estrutura 3D</span>
                <div class="catalog-filter-bar" role="group" aria-label="Modo de suporte da trepadeira">
                  ${VINE_SUPPORT_OPTIONS.map(
                    opt => `<button type="button" class="catalog-filter-btn" data-vine-support="${opt.id}" title="${opt.subtitle}" aria-pressed="false">${opt.shortLabel}</button>`,
                  ).join('')}
                </div>
              </div>
              <p id="prop-vine-state-hint" class="flower-color-hint"></p>
            </div>
          </details>` : ''}
          ${category === 'produce' ? `<details id="prop-produce-controls" class="nature-card" open>
            <summary class="nature-card-head">
              <span>Estado do Fruto & Colheita</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="param-compact">
                <span>Apresentação (Inteiro / Cortado / Cacho)</span>
                <div class="catalog-filter-bar" role="group" aria-label="Apresentação do fruto">
                  ${PRODUCE_PRESENTATION_OPTIONS.map(
                    opt => `<button type="button" class="catalog-filter-btn" data-produce-presentation="${opt.id}" title="${opt.hint}" aria-pressed="false">${opt.label}</button>`,
                  ).join('')}
                </div>
              </div>
              <div class="param-compact">
                <span>Maturação / Frescor (Sobrevivência)</span>
                <div class="catalog-filter-bar" role="group" aria-label="Maturação ou apodrecimento do fruto">
                  ${PRODUCE_RIPENESS_OPTIONS.map(
                    opt => `<button type="button" class="catalog-filter-btn" data-produce-ripeness="${opt.id}" title="${opt.hint}" aria-pressed="false">${opt.label}</button>`,
                  ).join('')}
                </div>
              </div>
              <p id="prop-produce-state-hint" class="flower-color-hint"></p>
            </div>
          </details>` : ''}
          <details id="prop-subtype-card" class="nature-card" open hidden>
            <summary class="nature-card-head">
              <span>Espécie / Variedade</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <label class="param-compact">
                <span>Tipo botânico</span>
                <select id="prop-subtype" aria-label="Espécie ou variedade botânica"></select>
              </label>
              <p id="prop-subtype-hint" class="flower-color-hint"></p>
            </div>
          </details>
          ${catalogMarkup}
          <details class="nature-card flower-color-card" open>
            <summary class="nature-card-head">
              <span>${swatchMeta.title}</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="prop-quick-flower-color">${meta.colorLabels.primary}</label>
                  <div class="color-input-group">
                    <input id="prop-quick-flower-color" type="color" value="${defaultPreset.parameters.primaryColor}" aria-label="${swatchMeta.title}">
                    <button id="prop-quick-flower-clear" type="button" class="color-reset-btn" title="Voltar à cor padrão do modelo">Natural</button>
                  </div>
                </div>
                ${categorySwatchesMarkup}
              </div>
              <p class="flower-color-hint">${swatchMeta.hint}</p>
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
                  <span>Semente</span>
                  <input id="prop-seed" type="text" value="${defaultPreset.seed}" autocomplete="off">
                </label>
                <button id="prop-seed-dice" type="button" class="seed-dice-btn" title="Gerar nova semente" aria-label="Gerar nova semente">
                  <i class="ph-bold ph-dice-five" aria-hidden="true"></i>
                </button>
              </div>
              <label class="param-compact">
                <span>Nível de detalhe (LOD)</span>
                <select id="prop-lod">
                  <option value="0" selected>LOD 0 — Alto detalhe</option>
                  <option value="1">LOD 1 — Equilibrado</option>
                  <option value="2">LOD 2 — Otimizado</option>
                </select>
              </label>
            </div>
          </details>
        </div>

        <div class="nature-panel tab-content-stack" data-prop-panel="geometry" hidden>
          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Dimensões e Proporção</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">${geometryFields}</div>
          </details>
        </div>

        <div class="nature-panel tab-content-stack" data-prop-panel="detail" hidden>
          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Forma e Detalhamento</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">${detailFields}</div>
          </details>
          ${hasWind ? `<details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Vento no Viewport</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <label class="param-row">
                <span class="param-label">Brisa ao vivo</span>
                <input id="prop-wind-strength" type="number" min="0" max="1" step="0.05" value="0.25">
              </label>
            </div>
          </details>` : ''}
        </div>

        <div class="nature-panel tab-content-stack" data-prop-panel="appearance" hidden>
          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Paleta de Cores</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="prop-primary-color">${meta.colorLabels.primary}</label>
                  <div class="color-input-group">
                    <input id="prop-primary-color" type="color" value="${defaultPreset.parameters.primaryColor}">
                    <button id="prop-primary-color-clear" type="button" class="color-reset-btn" title="Voltar à cor padrão do modelo">Natural</button>
                  </div>
                </div>
                ${categorySwatchesMarkup}
              </div>
              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="prop-secondary-color">${meta.colorLabels.secondary}</label>
                  <div class="color-input-group">
                    <input id="prop-secondary-color" type="color" value="${defaultPreset.parameters.secondaryColor}">
                  </div>
                </div>
              </div>
              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="prop-accent-color">${meta.colorLabels.accent}</label>
                  <div class="color-input-group">
                    <input id="prop-accent-color" type="color" value="${defaultPreset.parameters.accentColor}">
                  </div>
                </div>
              </div>
            </div>
          </details>
          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Superfície PBR</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              ${createFieldMarkup('surfaceRoughness', 'Rugosidade global', 0.12, 1.0, 0.02, defaultPreset.parameters.surfaceRoughness)}
              <button id="prop-open-material-studio" type="button" class="flora-btn-primary">
                <i class="ph-bold ph-swatches" aria-hidden="true"></i><span>Abrir Estúdio de Materiais PBR</span>
              </button>
            </div>
          </details>
        </div>
      </form>
    </aside>
  </main>`;
}

export function startNaturePropLab(category: NaturePropCategory, initialVariant?: string | null): void {
  const meta = NATURE_PROP_CATEGORY_META[category];
  document.title = `Flora Gen · ${meta.label}`;
  document.body.innerHTML = createPropLabMarkup(category);

  const canvas = requireControl<HTMLCanvasElement>('prop-canvas');
  const form = requireControl<HTMLFormElement>('prop-form');
  const metrics = requireControl<HTMLElement>('tree-metrics');
  const status = requireControl<HTMLElement>('prop-status');
  const subtitle = requireControl<HTMLElement>('prop-active-subtitle');
  const styleLabelEl = document.querySelector<HTMLElement>('[data-style-label]');
  const seedInput = requireControl<HTMLInputElement>('prop-seed');
  const lodSelect = requireControl<HTMLSelectElement>('prop-lod');
  const primaryColorInput = requireControl<HTMLInputElement>('prop-primary-color');
  const secondaryColorInput = requireControl<HTMLInputElement>('prop-secondary-color');
  const accentColorInput = requireControl<HTMLInputElement>('prop-accent-color');
  const quickFlowerColorInput = document.getElementById('prop-quick-flower-color') as HTMLInputElement | null;
  const quickFlowerClearBtn = document.getElementById('prop-quick-flower-clear') as HTMLButtonElement | null;
  const primaryColorClearBtn = document.getElementById('prop-primary-color-clear') as HTMLButtonElement | null;
  const roughnessInput = requireControl<HTMLInputElement>('prop-surfaceRoughness');
  const windInput = document.getElementById('prop-wind-strength') as HTMLInputElement | null;
  const subtypeCard = requireControl<HTMLDetailsElement>('prop-subtype-card');
  const subtypeSelect = requireControl<HTMLSelectElement>('prop-subtype');
  const subtypeHint = requireControl<HTMLElement>('prop-subtype-hint');
  const produceStateHint = document.getElementById('prop-produce-state-hint');
  const vineStateHint = document.getElementById('prop-vine-state-hint');
  let renderedSubtypeVariant: NaturePropVariant | undefined;

  const resolvedInitialVariant: NaturePropVariant =
    initialVariant && (meta.variants as readonly string[]).includes(initialVariant)
      ? (initialVariant as NaturePropVariant)
      : meta.defaultVariant;

  let recipe: NaturePropRecipe = createNaturePropRecipe(resolvedInitialVariant);
  if (category === 'produce') {
    const query = new URLSearchParams(window.location.search);
    const qPres = query.get('presentation');
    const qRipe = query.get('ripeness');
    if (qPres && PRODUCE_PRESENTATION_OPTIONS.some(opt => opt.id === qPres)) {
      recipe.parameters.presentation = qPres as ProducePresentation;
    }
    if (qRipe && PRODUCE_RIPENESS_OPTIONS.some(opt => opt.id === qRipe)) {
      recipe.parameters.ripeness = qRipe as ProduceRipeness;
    }
  } else if (category === 'vines') {
    const query = new URLSearchParams(window.location.search);
    const qSupport = query.get('support') ?? query.get('supportMode');
    if (qSupport && VINE_SUPPORT_OPTIONS.some(opt => opt.id === qSupport)) {
      recipe.parameters.supportMode = qSupport as VineSupportMode;
    }
  }
  let activeAsset: NaturePropAsset | undefined;
  let activeBundle: ManagedPropTextureBundle | undefined;
  let pbrResolution: 512 | 1024 = 512;

  const viewport = createTreeViewport(canvas, () => {
    if (!activeAsset) return;
    metrics.textContent = `${activeAsset.triangleCount.toLocaleString('pt-BR')} tris · ${activeAsset.meshCount} ${activeAsset.meshCount === 1 ? 'malha' : 'malhas'} · ${formatMeshEstimateKb(activeAsset.triangleCount)}`;
  });
  const overrides = new MaterialOverrideManager();
  const locks = createParameterLockStore();
  const history = createRecipeHistory<NaturePropRecipe>(structuredClone(recipe));

  const getFieldInput = (key: string): HTMLInputElement => requireControl<HTMLInputElement>(`prop-${key}`);

  function syncFormFromRecipe(): void {
    seedInput.value = recipe.seed;
    lodSelect.value = String(recipe.lod);
    primaryColorInput.value = recipe.parameters.primaryColor;
    if (quickFlowerColorInput) quickFlowerColorInput.value = recipe.parameters.primaryColor;
    secondaryColorInput.value = recipe.parameters.secondaryColor;
    accentColorInput.value = recipe.parameters.accentColor;
    const activeLower = recipe.parameters.primaryColor.toLowerCase();
    for (const chip of form.querySelectorAll<HTMLButtonElement>('[data-prop-flower-swatch]')) {
      const isMatch = chip.dataset.propFlowerSwatch?.toLowerCase() === activeLower;
      chip.classList.toggle('is-active', isMatch);
      chip.setAttribute('aria-pressed', String(isMatch));
    }
    roughnessInput.value = String(recipe.parameters.surfaceRoughness);

    for (const [key] of meta.fields) {
      const input = getFieldInput(key);
      input.value = String(recipe.parameters[key]);
      input.dispatchEvent(new Event('sync-slider'));
    }
    roughnessInput.dispatchEvent(new Event('sync-slider'));

    for (const card of document.querySelectorAll<HTMLButtonElement>('.nature-preset-card[data-model]')) {
      const active = card.dataset.model === recipe.parameters.variant;
      card.classList.toggle('is-active', active);
      card.setAttribute('aria-pressed', String(active));
    }

    const subtypes = getNaturePropSubtypes(recipe.parameters.variant);
    let activeSubtypeLabel = '';
    if (subtypes.length > 0) {
      subtypeCard.hidden = false;
      if (renderedSubtypeVariant !== recipe.parameters.variant) {
        subtypeSelect.innerHTML = subtypes
          .map(opt => `<option value="${opt.id}">${opt.label}</option>`)
          .join('');
        renderedSubtypeVariant = recipe.parameters.variant;
      }
      const activeSub = subtypes.find(opt => opt.id === recipe.parameters.subType) ?? subtypes[0]!;
      subtypeSelect.value = activeSub.id;
      subtypeHint.textContent = activeSub.subtitle;
      activeSubtypeLabel = activeSub.label;
    } else {
      subtypeCard.hidden = true;
      renderedSubtypeVariant = undefined;
    }

    const preset = NATURE_PROP_PRESETS[recipe.parameters.variant];
    const styleLabel = getStyleDisplayLabel(recipe.style);

    let produceSuffix = '';
    if (category === 'produce') {
      const activePresentation: ProducePresentation =
        recipe.parameters.presentation ?? preset.parameters.presentation ?? 'whole';
      const activeRipeness: ProduceRipeness =
        recipe.parameters.ripeness ?? preset.parameters.ripeness ?? 'ripe';
      for (const btn of form.querySelectorAll<HTMLButtonElement>('[data-produce-presentation]')) {
        const isMatch = btn.dataset.producePresentation === activePresentation;
        btn.classList.toggle('is-active', isMatch);
        btn.setAttribute('aria-pressed', String(isMatch));
      }
      for (const btn of form.querySelectorAll<HTMLButtonElement>('[data-produce-ripeness]')) {
        const isMatch = btn.dataset.produceRipeness === activeRipeness;
        btn.classList.toggle('is-active', isMatch);
        btn.setAttribute('aria-pressed', String(isMatch));
      }
      const presMeta = PRODUCE_PRESENTATION_OPTIONS.find(opt => opt.id === activePresentation);
      const ripeMeta = PRODUCE_RIPENESS_OPTIONS.find(opt => opt.id === activeRipeness);
      if (presMeta && ripeMeta) {
        produceSuffix = `${presMeta.label} · ${ripeMeta.label}`;
        if (produceStateHint) {
          produceStateHint.textContent = `${presMeta.hint} — ${ripeMeta.hint}.`;
        }
      }
    }

    let vineSuffix = '';
    if (category === 'vines') {
      const activeSupport: VineSupportMode =
        recipe.parameters.supportMode ?? preset.parameters.supportMode ?? 'wall';
      for (const btn of form.querySelectorAll<HTMLButtonElement>('[data-vine-support]')) {
        const isMatch = btn.dataset.vineSupport === activeSupport;
        btn.classList.toggle('is-active', isMatch);
        btn.setAttribute('aria-pressed', String(isMatch));
      }
      const supportMeta = VINE_SUPPORT_OPTIONS.find(opt => opt.id === activeSupport);
      if (supportMeta) {
        vineSuffix = supportMeta.label;
        if (vineStateHint) {
          vineStateHint.textContent = `${supportMeta.subtitle}.`;
        }
      }
    }

    const subtitleParts = [preset.label];
    if (activeSubtypeLabel) subtitleParts.push(activeSubtypeLabel);
    if (produceSuffix) subtitleParts.push(produceSuffix);
    if (vineSuffix) subtitleParts.push(vineSuffix);
    subtitleParts.push(styleLabel);
    subtitle.textContent = subtitleParts.join(' · ');
    if (styleLabelEl) styleLabelEl.textContent = styleLabel;
    syncShaderPopoverSelection(recipe.style);
  }

  function applyLiveOverrides(): void {
    if (!activeAsset || !activeBundle) return;
    overrides.applyToGroup(activeAsset.group, activeBundle.packsBySlot);
    viewport.redraw();
  }

  function getMaterialSnapshots(): StudioMaterialSnapshot[] {
    if (!activeAsset || !activeBundle) return [];
    const liveBySlot = new Map<MaterialSlotId, Three.MeshStandardMaterial>();
    activeAsset.group.traverse(node => {
      if (!(node instanceof Three.Mesh)) return;
      const mat = Array.isArray(node.material) ? node.material[0] : node.material;
      if (mat instanceof Three.MeshStandardMaterial) {
        liveBySlot.set(node.name as MaterialSlotId, mat);
      }
    });
    const snapshots: StudioMaterialSnapshot[] = [];
    for (const slot of activeAsset.activeSlots) {
      const pixels = activeBundle.pixelsBySlot[slot];
      if (!pixels) continue;
      snapshots.push({
        slotId: slot,
        meta: MATERIAL_SLOT_META[slot],
        pixels,
        liveMaterial: liveBySlot.get(slot),
      });
    }
    return snapshots;
  }

  const profiler = registerGlobalStageProfiler();

  function rebuildProp(fitCamera = false, recordHistory = true): void {
    const startMs = performance.now();
    try {
      const scenario = `prop:${recipe.category}:${recipe.parameters.variant}:lod${recipe.lod}:${recipe.style}`;
      const previousBundle = activeBundle;
      const allSlots: PropMeshSlot[] = ['surface', 'foliage', 'petals', 'soil'];
      const nextBundle = profiler.measure(scenario, 'materials', () =>
        createNaturePropTextureBundle(recipe, allSlots, pbrResolution),
      );
      const nextAsset = profiler.measure(scenario, 'geometry', () =>
        createNaturePropAsset(recipe, slot => nextBundle.getTextureSet(slot)),
      );
      activeBundle = nextBundle;
      activeAsset = nextAsset;
      overrides.applyToGroup(nextAsset.group, nextBundle.packsBySlot);

      viewport.setAsset(nextAsset, !fitCamera);
      previousBundle?.dispose();

      if (windInput) {
        viewport.setWind(Number(windInput.value) || 0, 1, 0.5);
      }

      const elapsed = Math.max(1, Math.round(performance.now() - startMs));
      metrics.textContent = `${nextAsset.triangleCount.toLocaleString('pt-BR')} tris · ${nextAsset.meshCount} ${nextAsset.meshCount === 1 ? 'malha' : 'malhas'} · ${formatMeshEstimateKb(nextAsset.triangleCount)}`;
      setNatureStatus(status, `${NATURE_PROP_PRESETS[recipe.parameters.variant].label} atualizado em ${elapsed} ms.`);

      if (recordHistory) {
        history.push(structuredClone(recipe));
        workspace.updateHistoryButtons(history.canUndo(), history.canRedo());
      }
      if (materialStudio.isOpen()) materialStudio.refresh();
    } catch (error) {
      setNatureStatus(status, error instanceof Error ? error.message : 'Erro ao gerar modelo.', true);
    }
  }

  function readRecipeFromForm(): NaturePropRecipe | undefined {
    const next: NaturePropRecipe = structuredClone(recipe);
    const seed = seedInput.value.trim();
    if (!seed) {
      setNatureStatus(status, 'Informe uma semente válida.', true);
      return undefined;
    }
    next.seed = seed;
    next.lod = Number(lodSelect.value) as 0 | 1 | 2;
    const subtypes = getNaturePropSubtypes(next.parameters.variant);
    if (subtypes.length > 0 && subtypeSelect.value) {
      next.parameters.subType = subtypeSelect.value;
    }
    next.parameters.primaryColor = primaryColorInput.value;
    next.parameters.secondaryColor = secondaryColorInput.value;
    next.parameters.accentColor = accentColorInput.value;

    const rough = Number(roughnessInput.value);
    if (!Number.isFinite(rough) || rough < 0.12 || rough > 1) return undefined;
    next.parameters.surfaceRoughness = rough;

    for (const [key, , min, max] of meta.fields) {
      const val = Number(getFieldInput(key).value);
      if (!Number.isFinite(val) || val < min || val > max) return undefined;
      next.parameters[key] = val;
    }
    return next;
  }

  const materialStudio = createMaterialStudioModal({
    getAssetSlug: () => `flora-gen-${recipe.parameters.variant}`,
    getAssetTitle: () => NATURE_PROP_PRESETS[recipe.parameters.variant].label,
    getSlots: getMaterialSnapshots,
    overrides,
    onApplyLive: applyLiveOverrides,
    onResolutionChange: res => {
      pbrResolution = res;
      rebuildProp(false, false);
    },
    onNotify: (msg, isError) => setNatureStatus(status, msg, isError),
  });

  const archiveModal = createArchiveModal({
    onExportGlb: () => requireControl<HTMLButtonElement>('prop-glb').click(),
    onExportObj: () => requireControl<HTMLButtonElement>('prop-obj').click(),
    onExportJson: () => requireControl<HTMLButtonElement>('prop-json').click(),
    onExportHtml: () => requireControl<HTMLButtonElement>('prop-html').click(),
    onOpenMaterialStudio: () => materialStudio.open(),
    onDownloadAllMaterialsZip: async () => {
      const slots = getMaterialSnapshots();
      if (slots.length === 0) return;
      const slug = `flora-gen-${recipe.parameters.variant}`;
      const bytes = await buildMaterialsZipBundle(slug, slots, overrides);
      downloadBlob(`${slug}-materiais.zip`, new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' }));
      setNatureStatus(status, 'Pacote ZIP de materiais PBR exportado.');
    },
    onImportJsonText: text => {
      try {
        const migrated = migrateAndParseNaturePropRecipe(JSON.parse(text) as unknown);
        const parsed = migrated.recipe;
        if (parsed.category !== category) {
          window.location.assign(`?props=${encodeURIComponent(parsed.category)}`);
          return;
        }
        recipe = parsed;
        syncFormFromRecipe();
        rebuildProp(true, true);
        setNatureStatus(status, formatMigrationStatus(migrated));
        archiveModal.close();
      } catch (error) {
        setNatureStatus(status, error instanceof Error ? error.message : 'JSON inválido.', true);
      }
    },
    onTriggerImportFile: () => requireControl<HTMLInputElement>('prop-import-file').click(),
  });

  const workspace = bindNatureWorkspace({
    viewport,
    onSelectShader: styleValue => {
      recipe = { ...recipe, style: styleValue as NaturePropStyle };
      syncFormFromRecipe();
      rebuildProp(false, true);
    },
    onUndo: () => {
      const prev = history.undo();
      if (!prev) return;
      recipe = structuredClone(prev);
      syncFormFromRecipe();
      rebuildProp(false, false);
      workspace.updateHistoryButtons(history.canUndo(), history.canRedo());
    },
    onRedo: () => {
      const next = history.redo();
      if (!next) return;
      recipe = structuredClone(next);
      syncFormFromRecipe();
      rebuildProp(false, false);
      workspace.updateHistoryButtons(history.canUndo(), history.canRedo());
    },
    onOpenMaterialStudio: () => materialStudio.open(),
    onOpenArchiveModal: () => archiveModal.open(),
  });

  bindNatureCameraTools(viewport);

  // Wire 4-tab inspector switching
  const tabButtons = document.querySelectorAll<HTMLButtonElement>('[data-prop-tab]');
  const tabPanels = document.querySelectorAll<HTMLElement>('[data-prop-panel]');
  for (const btn of tabButtons) {
    btn.addEventListener('click', () => {
      const target = btn.dataset.propTab;
      for (const b of tabButtons) {
        const active = b.dataset.propTab === target;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      }
      for (const panel of tabPanels) {
        panel.hidden = panel.dataset.propPanel !== target;
      }
    });
  }

  // Wire optional fruits group filter bar
  const propCatalogFilters = document.getElementById('prop-catalog-filters');
  if (propCatalogFilters) {
    propCatalogFilters.addEventListener('click', event => {
      const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-prop-filter]');
      const family = btn?.dataset.propFilter;
      if (!family) return;
      for (const chip of propCatalogFilters.querySelectorAll<HTMLButtonElement>('[data-prop-filter]')) {
        const active = chip.dataset.propFilter === family;
        chip.classList.toggle('is-active', active);
        chip.setAttribute('aria-pressed', String(active));
      }
      for (const section of document.querySelectorAll<HTMLElement>('#prop-catalog .catalog-section[data-section-family]')) {
        section.hidden = family !== 'all' && section.dataset.sectionFamily !== family;
      }
    });
  }

  // Wire catalog model cards
  const syncCategoryUrl = () => {
    if (category === 'produce') {
      const params = new URLSearchParams();
      params.set('props', category);
      params.set('model', recipe.parameters.variant);
      if (recipe.parameters.presentation) params.set('presentation', recipe.parameters.presentation);
      if (recipe.parameters.ripeness) params.set('ripeness', recipe.parameters.ripeness);
      window.history.replaceState(null, '', `?${params.toString()}`);
      return;
    }
    if (category === 'vines') {
      const params = new URLSearchParams();
      params.set('props', category);
      params.set('model', recipe.parameters.variant);
      if (recipe.parameters.supportMode) params.set('support', recipe.parameters.supportMode);
      window.history.replaceState(null, '', `?${params.toString()}`);
      return;
    }
    window.history.replaceState(null, '', `?props=${encodeURIComponent(category)}&model=${encodeURIComponent(recipe.parameters.variant)}`);
  };

  for (const card of document.querySelectorAll<HTMLButtonElement>('.nature-preset-card[data-model]')) {
    card.addEventListener('click', () => {
      const variant = card.dataset.model as NaturePropVariant;
      recipe = createNaturePropRecipe(variant, undefined, recipe.style);
      syncCategoryUrl();
      syncFormFromRecipe();
      rebuildProp(true, true);
    });
  }

  // Wire Vine support modes (wall / arch / hanging / ground)
  if (category === 'vines') {
    form.addEventListener('click', event => {
      const supportBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-vine-support]');
      if (supportBtn?.dataset.vineSupport) {
        const next = structuredClone(recipe);
        next.parameters.supportMode = supportBtn.dataset.vineSupport as VineSupportMode;
        recipe = next;
        syncCategoryUrl();
        syncFormFromRecipe();
        rebuildProp(true, true);
      }
    });
  }

  // Wire Produce Presentation (Inteiro / Cortado / Cacho) & Ripeness (Verde / Maduro / Passado / Podre)
  if (category === 'produce') {
    form.addEventListener('click', event => {
      const presBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-produce-presentation]');
      if (presBtn?.dataset.producePresentation) {
        const next = structuredClone(recipe);
        next.parameters.presentation = presBtn.dataset.producePresentation as ProducePresentation;
        recipe = next;
        syncCategoryUrl();
        syncFormFromRecipe();
        rebuildProp(true, true);
        return;
      }
      const ripeBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-produce-ripeness]');
      if (ripeBtn?.dataset.produceRipeness) {
        const next = structuredClone(recipe);
        next.parameters.ripeness = ripeBtn.dataset.produceRipeness as ProduceRipeness;
        recipe = next;
        syncCategoryUrl();
        syncFormFromRecipe();
        rebuildProp(false, true);
      }
    });
  }

  // Wire orchard tree cards inside Frutas e Frutíferas
  for (const card of document.querySelectorAll<HTMLButtonElement>('.nature-preset-card[data-orchard-tree]')) {
    card.addEventListener('click', () => {
      const species = card.dataset.orchardTree;
      if (!species) return;
      window.location.assign(`?props=fruits&orchard=${encodeURIComponent(species)}`);
    });
  }

  const syncPropFlowerColor = (hex: string, rebuildNow = false): void => {
    primaryColorInput.value = hex;
    if (quickFlowerColorInput) quickFlowerColorInput.value = hex;
    if (rebuildNow) {
      const next = readRecipeFromForm();
      if (!next) return;
      recipe = next;
      syncFormFromRecipe();
      rebuildProp(false, true);
    }
  };

  if (quickFlowerColorInput) {
    quickFlowerColorInput.addEventListener('input', () => {
      primaryColorInput.value = quickFlowerColorInput.value;
    });
  }
  primaryColorInput.addEventListener('input', () => {
    if (quickFlowerColorInput) quickFlowerColorInput.value = primaryColorInput.value;
  });

  subtypeSelect.addEventListener('change', event => {
    event.stopPropagation();
    const subtypes = getNaturePropSubtypes(recipe.parameters.variant);
    const chosen = subtypes.find(opt => opt.id === subtypeSelect.value);
    if (!chosen) return;
    const next = structuredClone(recipe);
    next.parameters.subType = chosen.id;
    if (chosen.colors) {
      next.parameters.primaryColor = chosen.colors.primary;
      next.parameters.secondaryColor = chosen.colors.secondary;
      next.parameters.accentColor = chosen.colors.accent;
    }
    recipe = next;
    syncFormFromRecipe();
    rebuildProp(true, true);
  });

  const resetPropFlowerColor = (): void => {
    const subtypes = getNaturePropSubtypes(recipe.parameters.variant);
    const activeSub = subtypes.find(opt => opt.id === recipe.parameters.subType);
    const nativeHex = activeSub?.colors?.primary ?? NATURE_PROP_PRESETS[recipe.parameters.variant].parameters.primaryColor;
    syncPropFlowerColor(nativeHex, true);
  };
  quickFlowerClearBtn?.addEventListener('click', resetPropFlowerColor);
  primaryColorClearBtn?.addEventListener('click', resetPropFlowerColor);

  form.addEventListener('click', event => {
    const swatch = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-prop-flower-swatch]');
    if (!swatch) return;
    const hex = swatch.dataset.propFlowerSwatch;
    if (hex) syncPropFlowerColor(hex, true);
  });

  // Wire live form editing
  let rebuildTimer: number | undefined;
  const scheduleRebuild = () => {
    window.clearTimeout(rebuildTimer);
    rebuildTimer = window.setTimeout(() => {
      const next = readRecipeFromForm();
      if (!next) return;
      recipe = next;
      syncFormFromRecipe();
      rebuildProp(false, true);
    }, 35);
  };
  form.addEventListener('input', scheduleRebuild);
  form.addEventListener('change', scheduleRebuild);

  // Wire randomize (honoring parameter locks!) & reset
  requireControl<HTMLButtonElement>('prop-randomize').addEventListener('click', () => {
    const next = structuredClone(recipe);
    next.seed = generateNatureSeed(meta.seedPrefix);
    for (const [key, , min, max, step] of meta.fields) {
      if (locks.isLocked(key)) continue;
      const base = NATURE_PROP_PRESETS[next.parameters.variant].parameters[key];
      const jitter = (Math.random() - 0.5) * (max - min) * 0.34;
      const raw = Math.min(max, Math.max(min, base + jitter));
      next.parameters[key] = Number((Math.round(raw / step) * step).toFixed(3));
    }
    recipe = next;
    syncFormFromRecipe();
    rebuildProp(false, true);
  });

  requireControl<HTMLButtonElement>('prop-seed-dice').addEventListener('click', () => {
    recipe = { ...recipe, seed: generateNatureSeed(meta.seedPrefix) };
    syncFormFromRecipe();
    rebuildProp(false, true);
  });

  requireControl<HTMLButtonElement>('prop-reset').addEventListener('click', () => {
    overrides.resetAll();
    recipe = createNaturePropRecipe(recipe.parameters.variant, undefined, recipe.style);
    syncFormFromRecipe();
    rebuildProp(true, true);
  });

  requireControl<HTMLButtonElement>('prop-open-material-studio').addEventListener('click', () => materialStudio.open());
  requireControl<HTMLButtonElement>('prop-import-trigger').addEventListener('click', () => {
    requireControl<HTMLInputElement>('prop-import-file').click();
  });

  bindRecipeImport(
    requireControl<HTMLInputElement>('prop-import-file'),
    migrateAndParseNaturePropRecipe,
    imported => {
      recipe = imported.recipe;
      syncFormFromRecipe();
      rebuildProp(true, true);
      setNatureStatus(status, formatMigrationStatus(imported));
    },
    msg => setNatureStatus(status, msg, true),
  );

  bindNatureExports({
    prefix: 'prop',
    title: `Flora Gen · ${meta.label}`,
    getAsset: () =>
      activeAsset
        ? {
            group: activeAsset.group,
            triangles: activeAsset.triangleCount,
            metadata: { dimensions: [recipe.parameters.width, recipe.parameters.height, recipe.parameters.depth] },
            setWind: (t, s) => activeAsset?.updateWind(t, s),
          }
        : undefined,
    getRecipe: () => recipe,
    beforeExport: () => {
      activeAsset?.updateWind(0, 0);
    },
    onStatus: (msg, isError) => setNatureStatus(status, msg, isError),
  });

  // Enhance numeric controls with sliders + PropCraft parameter locks
  bindNumericSliders(form);
  attachParameterLocks(form, locks);

  // Drive botanical breeze through tree-viewport's software-WebGL-aware loop
  if (windInput) {
    windInput.addEventListener('input', () => {
      viewport.setWind(Number(windInput.value) || 0, 1, 0.5);
    });
  }

  // Render genuine 3D WebGL thumbnails for every model card in the catalog!
  const thumbTasks = meta.variants
    .map(variant => {
      const button = document.querySelector<HTMLButtonElement>(`.nature-preset-card[data-model="${variant}"]`);
      if (!button) return undefined;
      return {
        key: `prop:v18:${category}:${variant}`,
        button,
        generate: () => {
          const previewRecipe = createNaturePropRecipe(variant);
          previewRecipe.lod = 1;
          const bundle = createNaturePropTextureBundle(previewRecipe, ['surface', 'foliage', 'petals', 'soil'], 512);
          const asset = createNaturePropAsset(previewRecipe, slot => bundle.getTextureSet(slot));
          return {
            group: asset.group,
            dispose: () => {
              asset.dispose();
              bundle.dispose();
            },
          };
        },
      };
    })
    .filter((t): t is NonNullable<typeof t> => t !== undefined);

  const orchardThumbTasks =
    category === 'fruits'
      ? ORCHARD_TREE_CARDS.map(entry => {
          const button = document.querySelector<HTMLButtonElement>(
            `.nature-preset-card[data-orchard-tree="${entry.id}"]`,
          );
          if (!button) return undefined;
          return {
            key: `tree:v5:${entry.id}`,
            button,
            generate: () => generateOrchardThumbnailAsset(entry.id),
          };
        }).filter((t): t is NonNullable<typeof t> => t !== undefined)
      : [];

  bindPresetThumbnails([...thumbTasks, ...orchardThumbTasks]);

  syncFormFromRecipe();
  rebuildProp(true, false);
}
