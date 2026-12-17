/**
 * Unified 3D botanical catalog and parameter schema introspection for the Flora Gen
 * REST API, MCP server, and CLI. Covers all 11 botanical categories (312 species & detached produce)
 * plus ornamental tree presets and curated showcase recipes.
 */

import { aquaticCatalog, aquaticFields, aquaticSpecies, type AquaticSpecies } from '../model/assets/aquatic';
import {
  NATURE_PROP_CATEGORY_META,
  NATURE_PROP_PRESETS,
  getNaturePropSubtypes,
} from '../model/assets/nature-prop';
import { PRODUCE_SECTION_GROUPS } from '../model/assets/nature-prop-catalog-produce';
import {
  naturePropCategories,
  producePresentations,
  produceRipenessStates,
  vineSupportModes,
  type NaturePropCategory,
  type NaturePropVariant,
} from '../model/assets/nature-prop-types';
import { shrubFields, shrubNames, shrubStages, shrubTypes, type ShrubType } from '../model/assets/shrub';
import {
  bloomStages,
  coniferSpecies,
  crownShapes,
  environmentalConditions,
  flowerModels,
  orchardSpecies,
  ornamentalPresets,
  palmSpecies,
  specialTreeSpecies,
  treeAges,
  treeBudgetProfiles,
  treeHealthStates,
  treeSeasons,
  treeSpecies,
  type OrnamentalPreset,
  type TreeSpecies,
} from '../model/assets/tree';
import { CURATED_TREE_RECIPES, type CuratedTreeRecipeEntry } from '../model/assets/tree-showcase';

export const FLORA_API_CATEGORIES = [
  'trees',
  'shrubs',
  'aquatic',
  ...naturePropCategories,
] as const;

export type FloraApiCategory = typeof FLORA_API_CATEGORIES[number];

export interface FloraCatalogEntry {
  readonly id: string;
  readonly category: FloraApiCategory;
  readonly label: string;
  readonly family: string;
  readonly subtitle?: string;
  readonly isOrnamentalTree?: boolean;
  readonly subtypes?: readonly string[];
  readonly supportedStyles: readonly string[];
  readonly supportedFormats: readonly FloraExportFormat[];
}

export const FLORA_EXPORT_FORMATS = [
  'glb',
  'obj',
  'obj-mtl-zip',
  'multi-lod-zip',
  'manifest',
] as const;

export type FloraExportFormat = typeof FLORA_EXPORT_FORMATS[number];

const TREE_SPECIES_LABELS: Readonly<Record<TreeSpecies, { label: string; family: string }>> = {
  oak: { label: 'Carvalho (Oak)', family: 'Frondosas' },
  willow: { label: 'Salgueiro (Willow)', family: 'Frondosas' },
  maple: { label: 'Bordo (Maple)', family: 'Frondosas' },
  birch: { label: 'Bétula (Birch)', family: 'Frondosas' },
  ginkgo: { label: 'Ginkgo Biloba', family: 'Frondosas' },
  aspen: { label: 'Álamo (Aspen)', family: 'Frondosas' },
  'japanese-maple': { label: 'Bordo Japonês (Japanese Maple)', family: 'Frondosas' },
  teak: { label: 'Teca (Teak)', family: 'Frondosas' },
  'tea-tree': { label: 'Árvore-do-Chá (Tea Tree)', family: 'Frondosas' },
  beech: { label: 'Faia Europeia (Beech)', family: 'Frondosas' },
  poplar: { label: 'Choupo (Poplar)', family: 'Frondosas' },
  pine: { label: 'Pinheiro (Pine)', family: 'Coníferas' },
  spruce: { label: 'Abeto (Spruce)', family: 'Coníferas' },
  cypress: { label: 'Cipreste (Cypress)', family: 'Coníferas' },
  araucaria: { label: 'Araucária', family: 'Coníferas' },
  sequoia: { label: 'Sequoia', family: 'Coníferas' },
  cedar: { label: 'Cedro-do-Líbano (Cedar)', family: 'Coníferas' },
  larch: { label: 'Lariço (Larch)', family: 'Coníferas' },
  'scots-pine': { label: 'Pinheiro-Silvestre (Scots Pine)', family: 'Coníferas' },
  palm: { label: 'Palmeira (Palm)', family: 'Palmeiras' },
  coconut: { label: 'Coqueiro (Coconut)', family: 'Palmeiras' },
  'date-palm': { label: 'Tamareira (Date Palm)', family: 'Palmeiras' },
  buriti: { label: 'Buriti (Mauritia flexuosa)', family: 'Palmeiras' },
  carnauba: { label: 'Carnaúba (Copernicia prunifera)', family: 'Palmeiras' },
  baobab: { label: 'Baobá (Baobab)', family: 'Especiais' },
  banyan: { label: 'Figueira-de-Bengala (Banyan)', family: 'Especiais' },
  eucalyptus: { label: 'Eucalipto (Eucalyptus)', family: 'Especiais' },
  jatoba: { label: 'Jatobá', family: 'Especiais' },
  bonsai: { label: 'Bonsai', family: 'Especiais' },
  olive: { label: 'Oliveira (Olive)', family: 'Especiais' },
  mangrove: { label: 'Mangue-vermelho (Mangrove)', family: 'Especiais' },
  'dragon-tree': { label: 'Árvore-do-Dragão (Dragon Tree)', family: 'Especiais' },
  'giant-bamboo': { label: 'Bambu-Gigante (Giant Bamboo)', family: 'Especiais' },
  'umbrella-acacia': { label: 'Acácia-de-Savana (Umbrella Acacia)', family: 'Especiais' },
  'joshua-tree': { label: 'Árvore-de-Josué (Joshua Tree)', family: 'Especiais' },
  banksia: { label: 'Banksia Australiana', family: 'Especiais' },
  marula: { label: 'Marula Africana', family: 'Especiais' },
  kapok: { label: 'Sumaúma (Kapok)', family: 'Especiais' },
  'brazil-nut-tree': { label: 'Castanheira-do-Pará (Brazil Nut)', family: 'Especiais' },
  'rubber-tree': { label: 'Seringueira (Rubber Tree)', family: 'Especiais' },
  brazilwood: { label: 'Pau-Brasil (Brazilwood)', family: 'Especiais' },
  'pau-ferro': { label: 'Pau-Ferro', family: 'Especiais' },
  cecropia: { label: 'Embaúba (Cecropia)', family: 'Especiais' },
  'dead-snag': { label: 'Árvore Morta (Dead Snag)', family: 'Especiais' },
  'charred-ashwood': { label: 'Árvore Carbonizada (Charred Ashwood)', family: 'Especiais' },
  'swamp-hollow': { label: 'Árvore Oca do Pântano (Swamp Hollow)', family: 'Especiais' },
  apple: { label: 'Macieira (Apple)', family: 'Frutíferas' },
  orange: { label: 'Laranjeira (Orange)', family: 'Frutíferas' },
  lemon: { label: 'Limoeiro (Lemon)', family: 'Frutíferas' },
  mango: { label: 'Mangueira (Mango)', family: 'Frutíferas' },
  jabuticaba: { label: 'Jabuticabeira', family: 'Frutíferas' },
  peach: { label: 'Pessegueiro (Peach)', family: 'Frutíferas' },
  'durian-tree': { label: 'Durianzeiro (Durian Tree)', family: 'Frutíferas' },
  'lychee-tree': { label: 'Lichieira (Lychee Tree)', family: 'Frutíferas' },
  'breadfruit-tree': { label: 'Fruta-Pão (Breadfruit Tree)', family: 'Frutíferas' },
  'fig-tree': { label: 'Figueira-Comum (Fig Tree)', family: 'Frutíferas' },
  'pear-tree': { label: 'Pereira (Pear Tree)', family: 'Frutíferas' },
  'plum-tree': { label: 'Ameixeira (Plum Tree)', family: 'Frutíferas' },
  'walnut-tree': { label: 'Nogueira (Walnut Tree)', family: 'Frutíferas' },
  'cocoa-tree': { label: 'Cacaueiro (Cocoa Tree)', family: 'Frutíferas' },
  'cupuacu-tree': { label: 'Cupuaçuzeiro (Cupuaçu Tree)', family: 'Frutíferas' },
  'acai-tree': { label: 'Açaizeiro (Açaí Palm)', family: 'Frutíferas' },
  'pequi-tree': { label: 'Pequizeiro (Pequi Tree)', family: 'Frutíferas' },
  'jackfruit-tree': { label: 'Jaqueira (Jackfruit Tree)', family: 'Frutíferas' },
  'soursop-tree': { label: 'Gravioleira (Soursop Tree)', family: 'Frutíferas' },
  'starfruit-tree': { label: 'Caramboleira (Starfruit Tree)', family: 'Frutíferas' },
  'coffee-tree': { label: 'Cafeeiro (Coffee Tree)', family: 'Frutíferas' },
};

const ORNAMENTAL_TREE_LABELS: Readonly<Record<OrnamentalPreset, string>> = {
  'ipe-yellow': 'Ipê-Amarelo (Ornamental)',
  'ipe-pink': 'Ipê-Rosa (Ornamental)',
  'ipe-purple': 'Ipê-Roxo (Ornamental)',
  'ipe-white': 'Ipê-Branco (Ornamental)',
  jacaranda: 'Jacarandá-Mimoso',
  flamboyant: 'Flamboyant',
  cherry: 'Cerejeira Sakura',
  quaresmeira: 'Quaresmeira',
  manaca: 'Manacá-da-Serra',
  magnolia: 'Magnólia',
  paineira: 'Paineira-Rosa',
  acacia: 'Acácia-Amarela',
};

const TREE_API_STYLES = ['faceted', 'cartoon'] as const;
const SHRUB_AND_PROP_API_STYLES = ['stylized', 'cartoon'] as const;

let cachedEntries: readonly FloraCatalogEntry[] | null = null;

function buildCatalogEntries(): readonly FloraCatalogEntry[] {
  const entries: FloraCatalogEntry[] = [];

  for (const species of treeSpecies) {
    const meta = TREE_SPECIES_LABELS[species];
    entries.push({
      id: species,
      category: 'trees',
      label: meta.label,
      family: meta.family,
      supportedStyles: TREE_API_STYLES,
      supportedFormats: FLORA_EXPORT_FORMATS,
    });
  }

  for (const ornamental of ornamentalPresets) {
    entries.push({
      id: ornamental,
      category: 'trees',
      label: ORNAMENTAL_TREE_LABELS[ornamental],
      family: 'Ornamentais Floridas',
      isOrnamentalTree: true,
      supportedStyles: TREE_API_STYLES,
      supportedFormats: FLORA_EXPORT_FORMATS,
    });
  }

  for (const type of shrubTypes) {
    entries.push({
      id: type,
      category: 'shrubs',
      label: shrubNames[type],
      family: 'Arbustos',
      supportedStyles: SHRUB_AND_PROP_API_STYLES,
      supportedFormats: FLORA_EXPORT_FORMATS,
    });
  }
  entries.push({
    id: 'boxwood',
    category: 'shrubs',
    label: 'Buxo Topiário (Boxwood V2)',
    family: 'Arbustos',
    subtitle: 'Arbusto geométrico topiário com poda configurável',
    supportedStyles: SHRUB_AND_PROP_API_STYLES,
    supportedFormats: FLORA_EXPORT_FORMATS,
  });

  for (const species of aquaticSpecies) {
    const meta = aquaticCatalog[species];
    entries.push({
      id: species,
      category: 'aquatic',
      label: meta.name,
      family: meta.habit,
      subtitle: `${meta.scientific} — ${meta.description}`,
      supportedStyles: ['realistic'],
      supportedFormats: FLORA_EXPORT_FORMATS,
    });
  }

  const produceFamilyByVariant = new Map<string, string>();
  for (const group of PRODUCE_SECTION_GROUPS) {
    for (const variant of group.variants) {
      produceFamilyByVariant.set(variant, group.label);
    }
  }

  for (const category of naturePropCategories) {
    const categoryMeta = NATURE_PROP_CATEGORY_META[category];
    for (const variant of categoryMeta.variants) {
      const preset = NATURE_PROP_PRESETS[variant];
      const subtypes = getNaturePropSubtypes(variant).map(item => item.id);
      entries.push({
        id: variant,
        category,
        label: preset.label,
        family: category === 'produce' ? (produceFamilyByVariant.get(variant) ?? categoryMeta.label) : categoryMeta.label,
        subtitle: preset.subtitle,
        ...(subtypes.length > 0 ? { subtypes } : {}),
        supportedStyles: SHRUB_AND_PROP_API_STYLES,
        supportedFormats: FLORA_EXPORT_FORMATS,
      });
    }
  }

  return entries;
}

export function getAllCatalogEntries(): readonly FloraCatalogEntry[] {
  if (!cachedEntries) {
    cachedEntries = buildCatalogEntries();
  }
  return cachedEntries;
}

export function isFloraApiCategory(value: unknown): value is FloraApiCategory {
  return typeof value === 'string' && (FLORA_API_CATEGORIES as readonly string[]).includes(value);
}

export function isTreeSpeciesId(value: string): value is TreeSpecies {
  return (treeSpecies as readonly string[]).includes(value);
}

export function isOrnamentalPresetId(value: string): value is OrnamentalPreset {
  return (ornamentalPresets as readonly string[]).includes(value);
}

export function isShrubSpeciesId(value: string): value is ShrubType | 'boxwood' {
  return value === 'boxwood' || (shrubTypes as readonly string[]).includes(value);
}

export function isAquaticSpeciesId(value: string): value is AquaticSpecies {
  return (aquaticSpecies as readonly string[]).includes(value);
}

export function isNaturePropVariantId(value: string): value is NaturePropVariant {
  return Object.prototype.hasOwnProperty.call(NATURE_PROP_PRESETS, value);
}

function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export interface CatalogQueryOptions {
  readonly category?: string;
  readonly search?: string;
  readonly limit?: number;
}

export interface CatalogQueryResult {
  readonly total: number;
  readonly returned: number;
  readonly categories: readonly {
    readonly id: FloraApiCategory;
    readonly count: number;
  }[];
  readonly items: readonly FloraCatalogEntry[];
  readonly curatedPresetCount: number;
  readonly supportedFormats: readonly FloraExportFormat[];
}

export function queryFloraCatalog(options: CatalogQueryOptions = {}): CatalogQueryResult {
  const all = getAllCatalogEntries();
  const counts = new Map<FloraApiCategory, number>();
  for (const cat of FLORA_API_CATEGORIES) counts.set(cat, 0);
  for (const item of all) {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  }

  let filtered = all;
  if (options.category && options.category !== 'all') {
    if (!isFloraApiCategory(options.category)) {
      throw new Error(
        `Categoria desconhecida "${options.category}". Categorias válidas: ${FLORA_API_CATEGORIES.join(', ')}.`,
      );
    }
    filtered = filtered.filter(item => item.category === options.category);
  }

  if (options.search && options.search.trim().length > 0) {
    const q = normalizeQuery(options.search);
    filtered = filtered.filter(item =>
      normalizeQuery(`${item.id} ${item.label} ${item.family} ${item.subtitle ?? ''} ${item.category}`).includes(q),
    );
  }

  const limit = Math.max(1, Math.min(600, Math.round(options.limit ?? 500)));
  const items = filtered.slice(0, limit);

  return {
    total: filtered.length,
    returned: items.length,
    categories: FLORA_API_CATEGORIES.map(id => ({ id, count: counts.get(id) ?? 0 })),
    items,
    curatedPresetCount: CURATED_TREE_RECIPES.length,
    supportedFormats: FLORA_EXPORT_FORMATS,
  };
}

export interface CuratedPresetSummary {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly tag: CuratedTreeRecipeEntry['tag'];
  readonly species: string;
  readonly style: string;
  readonly seed: string;
}

export function listCuratedPresets(): readonly CuratedPresetSummary[] {
  return CURATED_TREE_RECIPES.map(entry => {
    const built = entry.buildRecipe();
    return {
      id: entry.id,
      name: entry.name,
      subtitle: entry.subtitle,
      tag: entry.tag,
      species: built.parameters.ornamental ?? built.parameters.species,
      style: built.style,
      seed: built.seed,
    };
  });
}

/**
 * Resolves the canonical category for a given species/variant identifier.
 * Throws if an explicit category conflicts with the species.
 */
export function resolveCategoryForSpecies(
  species: string,
  explicitCategory?: FloraApiCategory,
): FloraApiCategory {
  if (explicitCategory) {
    if (explicitCategory === 'trees') {
      if (isTreeSpeciesId(species) || isOrnamentalPresetId(species)) return 'trees';
      throw new Error(`Espécie "${species}" não pertence à categoria "trees".`);
    }
    if (explicitCategory === 'shrubs') {
      if (isShrubSpeciesId(species)) return 'shrubs';
      throw new Error(`Espécie "${species}" não pertence à categoria "shrubs".`);
    }
    if (explicitCategory === 'aquatic') {
      if (isAquaticSpeciesId(species)) return 'aquatic';
      throw new Error(`Espécie "${species}" não pertence à categoria "aquatic".`);
    }
    const meta = NATURE_PROP_CATEGORY_META[explicitCategory];
    if ((meta.variants as readonly string[]).includes(species)) {
      return explicitCategory;
    }
    throw new Error(`Variante "${species}" não pertence à categoria "${explicitCategory}".`);
  }

  if (isTreeSpeciesId(species) || isOrnamentalPresetId(species)) return 'trees';
  if (isShrubSpeciesId(species)) return 'shrubs';
  if (isAquaticSpeciesId(species)) return 'aquatic';
  if (isNaturePropVariantId(species)) {
    return NATURE_PROP_PRESETS[species].category;
  }

  throw new Error(
    `Espécie ou variante desconhecida: "${species}". Consulte GET /api/v1/catalog ou a tool flora_list_catalog.`,
  );
}

/**
 * Returns a structured parameter schema and ready-to-use JSON example for any category or species.
 */
export function getCategoryOrSpeciesSchema(target: string): Record<string, unknown> {
  const category = isFloraApiCategory(target)
    ? target
    : resolveCategoryForSpecies(target);
  const exampleSpecies = isFloraApiCategory(target)
    ? (category === 'trees'
        ? 'oak'
        : category === 'shrubs'
          ? 'azalea'
          : category === 'aquatic'
            ? 'victoria'
            : NATURE_PROP_CATEGORY_META[category].defaultVariant)
    : target;

  if (category === 'trees') {
    return {
      category: 'trees',
      exampleSpecies,
      styles: TREE_API_STYLES,
      lods: [0, 1, 2],
      formats: FLORA_EXPORT_FORMATS,
      speciesGroups: {
        broadleaf: ['oak', 'willow', 'maple', 'birch', 'ginkgo', 'aspen', 'japanese-maple', 'teak', 'tea-tree', 'beech', 'poplar'],
        conifers: coniferSpecies,
        palms: palmSpecies,
        special: specialTreeSpecies,
        orchard: orchardSpecies,
        ornamental: ornamentalPresets,
      },
      parameters: {
        height: { type: 'number', min: 1.4, max: 32, description: 'Altura total em metros' },
        trunkRadius: { type: 'number', min: 0.08, max: 2.4, description: 'Raio do tronco em metros' },
        crownWidth: { type: 'number', min: 0.7, max: 14, description: 'Largura da copa em metros' },
        density: { type: 'number', min: 0.25, max: 1.2, description: 'Densidade geral da folhagem' },
        curvature: { type: 'number', min: 0, max: 0.55, description: 'Curvatura orgânica do tronco' },
        branchLevels: { type: 'integer', min: 1, max: 4 },
        season: { enum: treeSeasons },
        age: { enum: treeAges },
        health: { enum: treeHealthStates },
        bloomStage: { enum: bloomStages },
        crownShape: { enum: crownShapes },
        flowerModel: { enum: flowerModels },
        condition: { enum: environmentalConditions },
        budgetProfile: { enum: treeBudgetProfiles },
        flowerDensity: { type: 'number', min: 0, max: 1 },
        flowerColor: { type: 'string', format: 'hex-color', example: '#f4c623' },
        leafColor: { type: 'string', format: 'hex-color', example: '#4d7c3f' },
        barkColor: { type: 'string', format: 'hex-color', example: '#5a4636' },
        growthYears: { type: 'integer', min: 1, max: 120 },
      },
      exampleRequest: {
        category: 'trees',
        species: exampleSpecies,
        seed: 'AGENT-TREE-001',
        style: 'faceted',
        lod: 1,
        format: 'glb',
        parameters: {
          season: 'spring',
          condition: 'none',
        },
      },
    };
  }

  if (category === 'shrubs') {
    return {
      category: 'shrubs',
      exampleSpecies,
      styles: SHRUB_AND_PROP_API_STYLES,
      lods: [0, 1, 2],
      formats: FLORA_EXPORT_FORMATS,
      species: [...shrubTypes, 'boxwood'],
      stages: shrubStages,
      numericFields: shrubFields.map(([key, label, min, max]) => ({ key, label, min, max })),
      exampleRequest: {
        category: 'shrubs',
        species: exampleSpecies,
        seed: 'AGENT-SHRUB-001',
        style: 'stylized',
        lod: 0,
        format: 'glb',
        parameters: {
          stage: 'bloom',
        },
      },
    };
  }

  if (category === 'aquatic') {
    return {
      category: 'aquatic',
      exampleSpecies,
      styles: ['realistic'],
      lods: [0, 1, 2],
      formats: FLORA_EXPORT_FORMATS,
      species: aquaticSpecies,
      numericFields: aquaticFields.map(([key, label, min, max, step]) => ({ key, label, min, max, step })),
      exampleRequest: {
        category: 'aquatic',
        species: exampleSpecies,
        seed: 'AGENT-AQUATIC-001',
        lod: 0,
        format: 'glb',
      },
    };
  }

  const propCategory: NaturePropCategory = category;
  const meta = NATURE_PROP_CATEGORY_META[propCategory];
  const subtypes = isNaturePropVariantId(exampleSpecies) ? getNaturePropSubtypes(exampleSpecies) : [];
  return {
    category: propCategory,
    label: meta.label,
    exampleSpecies,
    styles: SHRUB_AND_PROP_API_STYLES,
    lods: [0, 1, 2],
    formats: FLORA_EXPORT_FORMATS,
    variants: meta.variants,
    subtypes: subtypes.map(s => ({ id: s.id, label: s.label, subtitle: s.subtitle })),
    ...(propCategory === 'vines'
      ? {
          supportModes: vineSupportModes,
        }
      : {}),
    ...(propCategory === 'produce'
      ? {
          presentations: producePresentations,
          ripenessStates: produceRipenessStates,
          sectionGroups: PRODUCE_SECTION_GROUPS.map(g => ({
            id: g.id,
            label: g.label,
            count: g.variants.length,
            variants: g.variants,
          })),
        }
      : {}),
    numericFields: meta.fields.map(([key, label, min, max, step]) => ({ key, label, min, max, step })),
    colorFields: meta.colorLabels,
    exampleRequest: {
      category: propCategory,
      species: exampleSpecies,
      seed: `AGENT-${propCategory.toUpperCase()}-001`,
      style: 'stylized',
      lod: 0,
      format: 'glb',
      ...(propCategory === 'vines' ? { supportMode: 'arch' } : {}),
      ...(propCategory === 'produce' ? { presentation: 'halved', ripeness: 'ripe' } : {}),
    },
  };
}
