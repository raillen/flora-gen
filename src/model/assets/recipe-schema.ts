/**
 * Versioned recipe schema, canonical serialization, and legacy migration pipeline (FG-014).
 * Pure module: zero DOM and zero Three.js dependencies.
 */

import { parseAquaticRecipe } from './aquatic';
import type { AquaticRecipe } from './aquatic';
import { parseMapCompositionRecipe } from './biome-composer';
import type { MapCompositionRecipe } from './biome-composer';
import { isRecord } from './contract';
import {
  getCategoryForVariant,
  getNaturePropSubtypes,
  NATURE_PROP_PRESETS,
  parseNaturePropRecipe,
} from './nature-prop';
import type { NaturePropCategory, NaturePropRecipe, NaturePropVariant } from './nature-prop';
import { parseShrubRecipe } from './shrub';
import type { ShrubRecipe } from './shrub';
import { parseTreeRecipe } from './tree';
import type { TreeRecipe } from './tree';

export const CURRENT_RECIPE_SCHEMA_VERSION = 2;

export type AnyFloraRecipe =
  | TreeRecipe
  | ShrubRecipe
  | AquaticRecipe
  | NaturePropRecipe
  | MapCompositionRecipe;

export interface RecipeMigrationNote {
  readonly from: string;
  readonly to: string;
  readonly reason: string;
}

export interface MigratedRecipeResult<Recipe extends AnyFloraRecipe> {
  readonly recipe: Recipe;
  readonly schemaVersion: number;
  readonly sourceSchemaVersion: number;
  readonly migrated: boolean;
  readonly migrations: readonly RecipeMigrationNote[];
}

export interface CanonicalRecipeEnvelope<Recipe extends AnyFloraRecipe> {
  readonly schemaVersion: typeof CURRENT_RECIPE_SCHEMA_VERSION;
  readonly recipe: Recipe;
}

const REMOVED_LEGACY_STYLES = new Set([
  'low-poly',
  'hand-painted',
  'toon',
  'voxel',
  'retro-ps1',
]);

interface LegacyVariantTarget {
  readonly variant: NaturePropVariant;
  readonly subType?: string;
}

interface LegacyVariantRule {
  readonly defaultTarget: LegacyVariantTarget;
  readonly bySubType?: Readonly<Record<string, LegacyVariantTarget>>;
}

/**
 * Declarative migration map from previously bundled multi-species variants and renamed subtypes
 * to their new standalone single-species variants.
 */
const LEGACY_PROP_VARIANT_MIGRATIONS: Readonly<Record<string, LegacyVariantRule>> = {
  'pomegranate-avocado-persimmon': {
    defaultTarget: { variant: 'pomegranate', subType: 'ruby-wonderful' },
    bySubType: {
      'orchard-trio': { variant: 'pomegranate', subType: 'ruby-wonderful' },
      'pomegranate-loaded': { variant: 'pomegranate', subType: 'ruby-wonderful' },
      'avocado-persimmon-duo': { variant: 'avocado', subType: 'hass-avocado' },
    },
  },
  'melon-vine': {
    defaultTarget: { variant: 'watermelon', subType: 'crimson-sweet-striped' },
    bySubType: {
      'classic-melon-trio': { variant: 'watermelon', subType: 'crimson-sweet-striped' },
      'yellow-canary-melon': { variant: 'melon', subType: 'yellow-canary-melon' },
      'cantaloupe-netted': { variant: 'melon', subType: 'netted-cantaloupe' },
    },
  },
  'tropical-orchard': {
    defaultTarget: { variant: 'cashew', subType: 'red-cashew' },
    bySubType: {
      'tropical-quartet': { variant: 'cashew', subType: 'red-cashew' },
      'cashew-guava-orchard': { variant: 'cashew', subType: 'red-cashew' },
      'pitanga-acerola-bush': { variant: 'pitanga', subType: 'ruby-pitanga' },
      'coconut-palm': { variant: 'dwarf-coconut', subType: 'green-dwarf-coconut' },
    },
  },
  'berry-bush': {
    defaultTarget: { variant: 'blackberry', subType: 'wild-blackberry' },
    bySubType: {
      'blackberry-bramble': { variant: 'blackberry', subType: 'wild-blackberry' },
      'raspberry-cane': { variant: 'raspberry', subType: 'red-raspberry' },
      'blueberry-cluster': { variant: 'blueberry', subType: 'highbush-blueberry' },
    },
  },
  'broccoli-cauliflower': {
    defaultTarget: { variant: 'broccoli', subType: 'calabrese-broccoli' },
    bySubType: {
      'broccoli-cauliflower-duo': { variant: 'broccoli', subType: 'calabrese-broccoli' },
      'romanesco-fractal': { variant: 'broccoli', subType: 'romanesco-fractal' },
      'purple-cauliflower-duo': { variant: 'cauliflower', subType: 'purple-cauliflower' },
      'purple-cauliflower': { variant: 'cauliflower', subType: 'purple-cauliflower' },
    },
  },
  'eggplant-pepper': {
    defaultTarget: { variant: 'eggplant', subType: 'black-beauty-eggplant' },
    bySubType: {
      'eggplant-bell-duo': { variant: 'eggplant', subType: 'black-beauty-eggplant' },
      'tricolor-bell-peppers': { variant: 'bell-pepper', subType: 'tricolor-bell-peppers' },
      'japanese-eggplant': { variant: 'eggplant', subType: 'japanese-striped-eggplant' },
    },
  },
  'leafy-greens': {
    defaultTarget: { variant: 'lettuce', subType: 'crispy-green-lettuce' },
    bySubType: {
      'garden-salad-trio': { variant: 'lettuce', subType: 'crispy-green-lettuce' },
      'lollo-rosso-lettuce': { variant: 'lettuce', subType: 'lollo-rosso-lettuce' },
      'tuscan-kale-chard': { variant: 'kale', subType: 'tuscan-lacinato-kale' },
      cabbage: { variant: 'cabbage', subType: 'purple-cabbage' },
    },
  },
  'root-vegetables': {
    defaultTarget: { variant: 'carrot', subType: 'nantes-orange-carrot' },
    bySubType: {
      'harvest-root-mix': { variant: 'carrot', subType: 'nantes-orange-carrot' },
      'rainbow-roots': { variant: 'carrot', subType: 'rainbow-heirloom-carrots' },
      'onion-garlic-bulbs': { variant: 'onion', subType: 'copper-yellow-onion' },
    },
  },
  'bean-trellis': {
    defaultTarget: { variant: 'green-bean', subType: 'green-pole-beans' },
    bySubType: {
      'green-pole-beans': { variant: 'green-bean', subType: 'green-pole-beans' },
      'sugar-snap-peas': { variant: 'pea-plant', subType: 'sugar-snap-peas' },
      'purple-wax-beans': { variant: 'green-bean', subType: 'purple-wax-beans' },
    },
  },
  'cucumber-zucchini': {
    defaultTarget: { variant: 'cucumber', subType: 'japanese-trellis-cucumber' },
    bySubType: {
      'cucumber-zucchini-duo': { variant: 'cucumber', subType: 'japanese-trellis-cucumber' },
      'cucumber-trellis': { variant: 'cucumber', subType: 'japanese-trellis-cucumber' },
      'zucchini-bush': { variant: 'zucchini', subType: 'italian-green-zucchini' },
    },
  },
  'okra-jilo': {
    defaultTarget: { variant: 'okra', subType: 'santa-cruz-green-okra' },
    bySubType: {
      'okra-jilo-duo': { variant: 'okra', subType: 'santa-cruz-green-okra' },
      'okra-tall': { variant: 'okra', subType: 'santa-cruz-green-okra' },
      'jilo-shrub': { variant: 'jilo', subType: 'morro-grande-green-jilo' },
    },
  },
  'cassava-sweet-potato': {
    defaultTarget: { variant: 'cassava', subType: 'manioc-cassava' },
    bySubType: {
      'tuber-harvest-duo': { variant: 'cassava', subType: 'manioc-cassava' },
      'cassava-bush': { variant: 'cassava', subType: 'manioc-cassava' },
      'sweet-potato-vine': { variant: 'sweet-potato', subType: 'purple-sweet-potato' },
    },
  },
  'leafy-salad-herbs': {
    defaultTarget: { variant: 'spinach', subType: 'savoy-spinach' },
    bySubType: {
      'salad-greens-trio': { variant: 'spinach', subType: 'savoy-spinach' },
      'savoy-spinach': { variant: 'spinach', subType: 'savoy-spinach' },
      'arugula-wild': { variant: 'arugula', subType: 'wild-rocket-arugula' },
      'watercress-clump': { variant: 'watercress', subType: 'stream-watercress' },
    },
  },
  'leek-scallion': {
    defaultTarget: { variant: 'leek', subType: 'giant-garden-leek' },
    bySubType: {
      'allium-greens-duo': { variant: 'leek', subType: 'giant-garden-leek' },
      'leek-clump': { variant: 'leek', subType: 'giant-garden-leek' },
      'scallion-clump': { variant: 'scallion', subType: 'bunching-scallions' },
    },
  },
  'artichoke-asparagus': {
    defaultTarget: { variant: 'artichoke', subType: 'green-globe-artichoke' },
    bySubType: {
      'gourmet-shoots-duo': { variant: 'artichoke', subType: 'green-globe-artichoke' },
      'artichoke-globe': { variant: 'artichoke', subType: 'green-globe-artichoke' },
      'asparagus-spears': { variant: 'asparagus', subType: 'spring-green-asparagus' },
    },
  },
  'parsley-coriander': {
    defaultTarget: { variant: 'parsley', subType: 'flat-leaf-parsley' },
    bySubType: {
      'flat-leaf-parsley': { variant: 'parsley', subType: 'flat-leaf-parsley' },
      'curly-parsley': { variant: 'parsley', subType: 'curly-parsley' },
      'coriander-cilantro': { variant: 'coriander', subType: 'blooming-umbel-coriander' },
    },
  },
  'chamomile-calendula': {
    defaultTarget: { variant: 'chamomile', subType: 'german-chamomile' },
    bySubType: {
      'medicinal-duo': { variant: 'chamomile', subType: 'german-chamomile' },
      'german-chamomile': { variant: 'chamomile', subType: 'german-chamomile' },
      'pot-calendula': { variant: 'calendula', subType: 'pot-calendula-orange' },
      'calendula-marigold': { variant: 'calendula', subType: 'pot-calendula-orange' },
    },
  },
  'lemongrass-melissa': {
    defaultTarget: { variant: 'lemongrass', subType: 'citronella-lemongrass' },
    bySubType: {
      'tea-garden-duo': { variant: 'lemongrass', subType: 'citronella-lemongrass' },
      'citronella-lemongrass': { variant: 'lemongrass', subType: 'citronella-lemongrass' },
      'lemon-balm-melissa': { variant: 'melissa', subType: 'lemon-balm-melissa' },
      'melissa-balm': { variant: 'melissa', subType: 'lemon-balm-melissa' },
    },
  },
  'thyme-oregano': {
    defaultTarget: { variant: 'thyme', subType: 'garden-thyme' },
    bySubType: {
      'garden-thyme': { variant: 'thyme', subType: 'garden-thyme' },
      'mediterranean-oregano': { variant: 'oregano', subType: 'mediterranean-oregano' },
      'sweet-marjoram': { variant: 'marjoram', subType: 'sweet-marjoram' },
    },
  },
  'sage-bay': {
    defaultTarget: { variant: 'sage', subType: 'silver-sage' },
    bySubType: {
      'sage-bay-duo': { variant: 'sage', subType: 'silver-sage' },
      'silver-sage': { variant: 'sage', subType: 'silver-sage' },
      'bay-laurel': { variant: 'bay-laurel', subType: 'bay-laurel-classic' },
      'bay-laurel-shrub': { variant: 'bay-laurel', subType: 'bay-laurel-classic' },
    },
  },
  'ginger-turmeric': {
    defaultTarget: { variant: 'ginger', subType: 'fresh-ginger' },
    bySubType: {
      'spice-rhizome-duo': { variant: 'ginger', subType: 'fresh-ginger' },
      'fresh-ginger': { variant: 'ginger', subType: 'fresh-ginger' },
      'golden-turmeric': { variant: 'turmeric', subType: 'golden-turmeric' },
      'turmeric-curcuma': { variant: 'turmeric', subType: 'golden-turmeric' },
    },
  },
  'aloe-agave': {
    defaultTarget: { variant: 'aloe-vera', subType: 'aloe-vera-medicinal' },
    bySubType: {
      'aloe-vera-medicinal': { variant: 'aloe-vera', subType: 'aloe-vera-medicinal' },
      'agave-americana-blue': { variant: 'agave', subType: 'agave-americana-blue' },
      'agave-attenuata-swan': { variant: 'agave', subType: 'agave-attenuata-swan' },
    },
  },
  'rosette-succulent': {
    defaultTarget: { variant: 'echeveria', subType: 'echeveria-elegans' },
    bySubType: {
      'echeveria-elegans': { variant: 'echeveria', subType: 'echeveria-elegans' },
      'sempervivum-ruby-cluster': { variant: 'sempervivum', subType: 'sempervivum-ruby-cluster' },
      'sedum-burrito-arrangement': { variant: 'sedum', subType: 'sedum-burrito-blue' },
    },
  },
};

const LEGACY_SUBTYPE_REDIRECTS: Readonly<Record<string, Readonly<Record<string, LegacyVariantTarget>>>> = {
  'bird-of-paradise': {
    'heliconia-rostrata': { variant: 'heliconia', subType: 'heliconia-rostrata' },
    'heliconia-bihai': { variant: 'heliconia', subType: 'heliconia-bihai' },
  },
  cattail: {
    'marsh-rush-papyrus': { variant: 'papyrus', subType: 'marsh-rush-papyrus' },
  },
  'water-lily': {
    victoria: { variant: 'victoria-regia', subType: 'victoria-amazonica' },
    lotus: { variant: 'lotus', subType: 'nelumbo-pink' },
    nymphaea: { variant: 'water-lily', subType: 'nymphaea-classic' },
  },
  cactus: {
    'agave-succulent': { variant: 'agave', subType: 'agave-americana-blue' },
  },
  daisy: {
    'chamomile-wild': { variant: 'daisy', subType: 'oxeye-meadow-daisy' },
  },
  'tomato-plant': {
    'cherry-vine-clusters': { variant: 'tomato-plant', subType: 'cherry-vine' },
    'golden-beefsteak': { variant: 'tomato-plant', subType: 'golden-heirloom' },
  },
  'corn-stalk': {
    'baby-sweet-corn': { variant: 'corn-stalk', subType: 'young-green-corn' },
  },
  lavender: {
    'french-topped': { variant: 'lavender', subType: 'french-butterfly' },
    'white-lavender': { variant: 'lavender', subType: 'white-alba-lavender' },
  },
};

function resolveLegacyPropVariant(
  variant: string,
  subType?: string,
): { target: LegacyVariantTarget; category: NaturePropCategory } | null {
  const bundledRule = LEGACY_PROP_VARIANT_MIGRATIONS[variant];
  if (bundledRule) {
    const matched = (subType && bundledRule.bySubType?.[subType]) || bundledRule.defaultTarget;
    return { target: matched, category: getCategoryForVariant(matched.variant) };
  }

  if (subType) {
    const redirected = LEGACY_SUBTYPE_REDIRECTS[variant]?.[subType];
    if (redirected) {
      return { target: redirected, category: getCategoryForVariant(redirected.variant) };
    }
  }

  return null;
}

function extractSourcePayload(
  raw: unknown,
  migrations: RecipeMigrationNote[],
): { payload: Record<string, unknown>; sourceSchemaVersion: number } {
  if (!isRecord(raw)) {
    throw new Error('Receita JSON inválida: esperado um objeto.');
  }

  let sourceSchemaVersion = 1;
  let candidate: Record<string, unknown> = raw;

  if ('schemaVersion' in raw) {
    const version = raw.schemaVersion;
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
      throw new Error('schemaVersion inválido na receita JSON.');
    }
    if (version > CURRENT_RECIPE_SCHEMA_VERSION) {
      throw new Error(
        `Versão de schema não suportada (${version}). Máxima suportada: ${CURRENT_RECIPE_SCHEMA_VERSION}.`,
      );
    }
    sourceSchemaVersion = version;

    // Supports both canonical envelope { schemaVersion: 2, recipe: {...} } and flat recipes with schemaVersion.
    if (isRecord(raw.recipe)) {
      candidate = raw.recipe;
    } else {
      const rest: Record<string, unknown> = { ...raw };
      delete rest.schemaVersion;
      candidate = rest;
    }
  } else {
    migrations.push({
      from: 'schemaVersion:ausente',
      to: `schemaVersion:${CURRENT_RECIPE_SCHEMA_VERSION}`,
      reason: 'Receita legada sem schemaVersion atualizada para o contrato canônico v2.',
    });
  }

  return { payload: { ...candidate }, sourceSchemaVersion };
}

function migrateLegacyStyleForTree(
  payload: Record<string, unknown>,
  migrations: RecipeMigrationNote[],
): void {
  const style = payload.style;
  if (typeof style !== 'string') return;

  if (REMOVED_LEGACY_STYLES.has(style)) {
    const targetStyle = style === 'toon' ? 'cartoon' : 'faceted';
    payload.style = targetStyle;
    delete payload.styleOptions;
    migrations.push({
      from: `style:${style}`,
      to: `style:${targetStyle}`,
      reason: `Estilo legado "${style}" foi descontinuado e migrado para o estilo ativo equivalente.`,
    });
  }

  if (payload.style === 'cartoon' && typeof payload.generatorVersion === 'number' && payload.generatorVersion < 10) {
    const oldVersion = payload.generatorVersion;
    payload.generatorVersion = 10;
    migrations.push({
      from: `generatorVersion:${oldVersion}`,
      to: 'generatorVersion:10',
      reason: 'Estilo Cartoon Cozy exige gerador de árvore V10.',
    });
  }

  if (payload.style === 'faceted' && payload.styleOptions !== undefined) {
    delete payload.styleOptions;
    migrations.push({
      from: 'styleOptions',
      to: 'removido',
      reason: 'Opções de estilo estilizado removidas ao migrar para PBR Estúdio.',
    });
  }
}

function migrateLegacyStyleForShrub(
  payload: Record<string, unknown>,
  migrations: RecipeMigrationNote[],
): void {
  const style = payload.style;
  if (typeof style !== 'string') return;

  if (REMOVED_LEGACY_STYLES.has(style)) {
    const isBoxwoodV2 = payload.generatorVersion === 2;
    const targetStyle = !isBoxwoodV2 && style === 'toon' ? 'cartoon' : 'stylized';
    payload.style = targetStyle;
    delete payload.styleOptions;
    migrations.push({
      from: `style:${style}`,
      to: `style:${targetStyle}`,
      reason: `Estilo legado "${style}" foi migrado para "${targetStyle}" compatível com arbustos.`,
    });
  }

  if (payload.style === 'stylized' && payload.styleOptions !== undefined) {
    delete payload.styleOptions;
    migrations.push({
      from: 'styleOptions',
      to: 'removido',
      reason: 'Opções de estilo removidas ao migrar arbusto para PBR Estúdio.',
    });
  }
}

function clampNumericParametersForCategory(
  params: Record<string, unknown>,
  variant: NaturePropVariant,
): void {
  const presetParams = NATURE_PROP_PRESETS[variant].parameters;
  // When cross-category migration occurs (e.g. wild-flora cactus -> flowers agave), align field ranges safely.
  if (typeof params.detailCount === 'number' && params.detailCount < 4 && getCategoryForVariant(variant) === 'flowers') {
    params.detailCount = presetParams.detailCount;
  }
  if (typeof params.depth === 'number' && params.depth < 1 && getCategoryForVariant(variant) === 'flowers') {
    params.depth = presetParams.depth;
  }
}

function migrateLegacyStyleForNatureProp(
  payload: Record<string, unknown>,
  migrations: RecipeMigrationNote[],
): void {
  if (payload.category === 'rocks') {
    throw new Error('Categoria legada "rocks" foi removida do Flora Gen (estúdio exclusivamente botânico).');
  }

  const style = payload.style;
  if (typeof style === 'string' && REMOVED_LEGACY_STYLES.has(style)) {
    const targetStyle = style === 'toon' ? 'cartoon' : 'stylized';
    payload.style = targetStyle;
    migrations.push({
      from: `style:${style}`,
      to: `style:${targetStyle}`,
      reason: `Estilo legado "${style}" foi migrado para "${targetStyle}".`,
    });
  }

  if (isRecord(payload.parameters) && typeof payload.parameters.variant === 'string') {
    const oldVariant = payload.parameters.variant;
    const oldSubType = typeof payload.parameters.subType === 'string' ? payload.parameters.subType : undefined;
    const resolved = resolveLegacyPropVariant(oldVariant, oldSubType);
    if (resolved) {
      const nextParams: Record<string, unknown> = {
        ...payload.parameters,
        variant: resolved.target.variant,
      };
      const validSubtypes = getNaturePropSubtypes(resolved.target.variant);
      if (resolved.target.subType) {
        nextParams.subType = resolved.target.subType;
      } else if (validSubtypes.length > 0) {
        nextParams.subType = NATURE_PROP_PRESETS[resolved.target.variant].parameters.subType;
      } else {
        delete nextParams.subType;
      }
      if (payload.category !== resolved.category) {
        clampNumericParametersForCategory(nextParams, resolved.target.variant);
        payload.category = resolved.category;
      }
      payload.parameters = nextParams;
      migrations.push({
        from: oldSubType ? `variant:${oldVariant}/${oldSubType}` : `variant:${oldVariant}`,
        to: resolved.target.subType
          ? `variant:${resolved.target.variant}/${resolved.target.subType}`
          : `variant:${resolved.target.variant}`,
        reason: `Planta agrupada legada "${oldVariant}" foi separada em espécie única "${resolved.target.variant}".`,
      });
    }
  }
}

function migrateLegacyStyleForBiomeMap(
  payload: Record<string, unknown>,
  migrations: RecipeMigrationNote[],
): void {
  const style = payload.style;
  if (typeof style === 'string' && REMOVED_LEGACY_STYLES.has(style)) {
    const targetStyle = style === 'toon' ? 'cartoon' : 'stylized';
    payload.style = targetStyle;
    migrations.push({
      from: `style:${style}`,
      to: `style:${targetStyle}`,
      reason: `Estilo legado "${style}" do compositor foi migrado para "${targetStyle}".`,
    });
  }

  if (Array.isArray(payload.placements)) {
    payload.placements = payload.placements.map((entry) => {
      if (!isRecord(entry) || !isRecord(entry.asset) || entry.asset.kind !== 'prop') {
        return entry;
      }
      const oldVariant = typeof entry.asset.variant === 'string' ? entry.asset.variant : '';
      const oldSubType = typeof entry.asset.subType === 'string' ? entry.asset.subType : undefined;
      const resolved = resolveLegacyPropVariant(oldVariant, oldSubType);
      if (!resolved) return entry;

      migrations.push({
        from: `placement:${oldVariant}`,
        to: `placement:${resolved.target.variant}`,
        reason: `Exemplar legado "${oldVariant}" do mapa foi atualizado para espécie única "${resolved.target.variant}".`,
      });

      return {
        ...entry,
        asset: {
          kind: 'prop',
          variant: resolved.target.variant,
          ...(resolved.target.subType ? { subType: resolved.target.subType } : {}),
        },
      };
    });
  }
}

export function migrateAndParseTreeRecipe(raw: unknown): MigratedRecipeResult<TreeRecipe> {
  const migrations: RecipeMigrationNote[] = [];
  const { payload, sourceSchemaVersion } = extractSourcePayload(raw, migrations);
  if (payload.generatorId !== 'deciduous-tree') {
    throw new Error('A receita importada não pertence ao gerador de árvores (deciduous-tree).');
  }
  migrateLegacyStyleForTree(payload, migrations);
  const recipe = parseTreeRecipe(payload);
  return {
    recipe,
    schemaVersion: CURRENT_RECIPE_SCHEMA_VERSION,
    sourceSchemaVersion,
    migrated: migrations.length > 0,
    migrations,
  };
}

export function migrateAndParseShrubRecipe(raw: unknown): MigratedRecipeResult<ShrubRecipe> {
  const migrations: RecipeMigrationNote[] = [];
  const { payload, sourceSchemaVersion } = extractSourcePayload(raw, migrations);
  if (payload.generatorId !== 'shrub') {
    throw new Error('A receita importada não pertence ao gerador de arbustos (shrub).');
  }
  migrateLegacyStyleForShrub(payload, migrations);
  const recipe = parseShrubRecipe(payload);
  return {
    recipe,
    schemaVersion: CURRENT_RECIPE_SCHEMA_VERSION,
    sourceSchemaVersion,
    migrated: migrations.length > 0,
    migrations,
  };
}

export function migrateAndParseAquaticRecipe(raw: unknown): MigratedRecipeResult<AquaticRecipe> {
  const migrations: RecipeMigrationNote[] = [];
  const { payload, sourceSchemaVersion } = extractSourcePayload(raw, migrations);
  if (payload.generatorId !== 'aquatic') {
    throw new Error('A receita importada não pertence ao gerador de aquáticas (aquatic).');
  }
  const recipe = parseAquaticRecipe(payload);
  return {
    recipe,
    schemaVersion: CURRENT_RECIPE_SCHEMA_VERSION,
    sourceSchemaVersion,
    migrated: migrations.length > 0,
    migrations,
  };
}

export function migrateAndParseNaturePropRecipe(raw: unknown): MigratedRecipeResult<NaturePropRecipe> {
  const migrations: RecipeMigrationNote[] = [];
  const { payload, sourceSchemaVersion } = extractSourcePayload(raw, migrations);
  if (payload.generatorId !== 'nature-prop') {
    throw new Error('A receita importada não pertence ao gerador botânico (nature-prop).');
  }
  migrateLegacyStyleForNatureProp(payload, migrations);
  const recipe = parseNaturePropRecipe(payload);
  return {
    recipe,
    schemaVersion: CURRENT_RECIPE_SCHEMA_VERSION,
    sourceSchemaVersion,
    migrated: migrations.length > 0,
    migrations,
  };
}

export function migrateAndParseMapCompositionRecipe(
  raw: unknown,
): MigratedRecipeResult<MapCompositionRecipe> {
  const migrations: RecipeMigrationNote[] = [];
  const { payload, sourceSchemaVersion } = extractSourcePayload(raw, migrations);
  if (payload.schema !== 'flora-gen-map') {
    throw new Error('A receita importada não pertence ao compositor de mapas (flora-gen-map).');
  }
  migrateLegacyStyleForBiomeMap(payload, migrations);
  const recipe = parseMapCompositionRecipe(payload);
  return {
    recipe,
    schemaVersion: CURRENT_RECIPE_SCHEMA_VERSION,
    sourceSchemaVersion,
    migrated: migrations.length > 0,
    migrations,
  };
}

/** Dispatches any Flora Gen JSON recipe (legacy flat or canonical v2 envelope) to its migrated parser. */
export function migrateAndParseAnyRecipe(raw: unknown): MigratedRecipeResult<AnyFloraRecipe> {
  const previewMigrations: RecipeMigrationNote[] = [];
  const { payload } = extractSourcePayload(raw, previewMigrations);
  if (payload.schema === 'flora-gen-map') {
    return migrateAndParseMapCompositionRecipe(raw);
  }
  switch (payload.generatorId) {
    case 'deciduous-tree':
      return migrateAndParseTreeRecipe(raw);
    case 'shrub':
      return migrateAndParseShrubRecipe(raw);
    case 'aquatic':
      return migrateAndParseAquaticRecipe(raw);
    case 'nature-prop':
      return migrateAndParseNaturePropRecipe(raw);
    default:
      throw new Error(`Gerador desconhecido ou não suportado: ${String(payload.generatorId ?? 'ausente')}.`);
  }
}

/** Serializes a recipe in canonical versioned JSON format (schemaVersion + recipe payload). */
export function serializeCanonicalRecipe<Recipe extends AnyFloraRecipe>(recipe: Recipe): string {
  const envelope: CanonicalRecipeEnvelope<Recipe> = {
    schemaVersion: CURRENT_RECIPE_SCHEMA_VERSION,
    recipe,
  };
  return `${JSON.stringify(envelope, null, 2)}\n`;
}

/** Summarizes migration notes into a short Portuguese status message for the UI toast. */
export function formatMigrationStatus(result: MigratedRecipeResult<AnyFloraRecipe>): string {
  if (!result.migrated) return 'Receita JSON importada.';
  const styleChange = result.migrations.find(note => note.from.startsWith('style:'));
  if (styleChange) {
    return `Receita legada importada e migrada (${styleChange.from.replace('style:', '')} → ${styleChange.to.replace('style:', '')}).`;
  }
  const variantChange = result.migrations.find(note => note.from.startsWith('variant:'));
  if (variantChange) {
    return `Receita legada migrada para espécie única (${variantChange.to.replace('variant:', '')}).`;
  }
  return `Receita legada v${result.sourceSchemaVersion} migrada para o formato atual.`;
}
