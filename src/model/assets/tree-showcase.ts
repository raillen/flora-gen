/**
 * Curated tree showcase recipes and pure A/B side-by-side comparison planner.
 * Pure domain module: zero DOM and zero Three.js dependencies.
 */

import { createAssetRandom, deriveAssetSeed } from './seed';
import {
  createTreeRecipe,
  parseTreeRecipe,
  type TreeRecipe,
  type TreeSeason,
} from './tree';

export type CuratedRecipeTag =
  | 'Outono'
  | 'Neve'
  | 'Anciã'
  | 'Costeira'
  | 'Exótica'
  | 'Floração'
  | 'Clima'
  | 'Survival'
  | 'Cartoon';

export interface CuratedTreeRecipeEntry {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly tag: CuratedRecipeTag;
  readonly accentColor: string;
  readonly buildRecipe: () => TreeRecipe;
}

export type TreeCompareAbMode = 'seed' | 'seasons' | 'growth' | 'climate' | 'style';

export interface TreeCompareAbModeSpec {
  readonly id: TreeCompareAbMode;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
}

export interface TreeCompareAbSlot {
  readonly id: string;
  readonly label: string;
  readonly recipe: TreeRecipe;
  readonly offsetIndex: number;
  readonly isPrimary: boolean;
  readonly canAdopt: boolean;
}

export interface TreeCompareAbPlan {
  readonly mode: TreeCompareAbMode;
  readonly modeLabel: string;
  readonly companionSeed: string;
  readonly slots: readonly TreeCompareAbSlot[];
}

export const TREE_COMPARE_AB_MODES: readonly TreeCompareAbModeSpec[] = [
  {
    id: 'seed',
    label: 'Sementes A/B',
    shortLabel: 'Sementes',
    description: 'Compara a árvore atual com uma variação determinística de semente lado a lado.',
  },
  {
    id: 'seasons',
    label: '4 Estações',
    shortLabel: 'Estações',
    description: 'Visualiza Primavera, Verão, Outono e Inverno da mesma árvore simultaneamente.',
  },
  {
    id: 'growth',
    label: 'Ciclo de Vida',
    shortLabel: 'Idade',
    description: 'Compara Muda (8a), Jovem (24a), Madura (58a) e Anciã (105a) lado a lado.',
  },
  {
    id: 'climate',
    label: 'Climas',
    shortLabel: 'Clima',
    description: 'Compara estado Natural, Neve acumulada e Musgo úmido simultaneamente.',
  },
  {
    id: 'style',
    label: 'PBR vs Cartoon',
    shortLabel: 'Estilos',
    description: 'Compara PBR Estúdio e Cartoon Cozy com a mesma estrutura e semente.',
  },
] as const;

const SEASON_LABELS: Readonly<Record<TreeSeason, string>> = {
  spring: 'Primavera',
  summer: 'Verão',
  autumn: 'Outono',
  winter: 'Inverno',
};

function buildCurated(
  species: Parameters<typeof createTreeRecipe>[0],
  seed: string,
  overrides: Partial<TreeRecipe['parameters']>,
  topOverrides?: Partial<Pick<TreeRecipe, 'style' | 'lod'>>,
): TreeRecipe {
  const base = createTreeRecipe(species, seed);
  return parseTreeRecipe({
    ...base,
    generatorVersion: 10,
    ...(topOverrides ?? {}),
    parameters: {
      ...base.parameters,
      ...overrides,
    },
  });
}

export const CURATED_TREE_RECIPES: readonly CuratedTreeRecipeEntry[] = [
  {
    id: 'ginkgo-golden-shrine',
    name: 'Ginkgo Dourado de Templo',
    subtitle: 'Leques açafrão luminosos no auge do outono',
    tag: 'Outono',
    accentColor: '#d99a1e',
    buildRecipe: () =>
      buildCurated('ginkgo', 'FG-SHOW-GINKGO-01', {
        season: 'autumn',
        growthYears: 58,
        branchStart: 0.34,
        branchSpread: 0.96,
        leafDensity: 0.92,
      }),
  },
  {
    id: 'cedar-snow-alpine',
    name: 'Cedro Alpino Nevado',
    subtitle: 'Patamares horizontais com neve acumulada',
    tag: 'Neve',
    accentColor: '#7ba7b8',
    buildRecipe: () =>
      buildCurated('cedar', 'FG-SHOW-CEDAR-SNOW', {
        season: 'winter',
        growthYears: 82,
        condition: 'snow',
        branchStart: 0.40,
        branchSpread: 1.08,
        crownShape: 'spreading',
        leafDensity: 0.94,
      }),
  },
  {
    id: 'olive-ancient-mediterranean',
    name: 'Oliveira Milenar',
    subtitle: 'Tronco retorcido com musgo e copa verde-sálvia',
    tag: 'Anciã',
    accentColor: '#7a8c6b',
    buildRecipe: () =>
      buildCurated('olive', 'FG-SHOW-OLIVE-OLD', {
        season: 'summer',
        age: 'old',
        growthYears: 112,
        woodTwist: 0.94,
        condition: 'moss',
        branchStart: 0.34,
        branchSpread: 1.24,
        crownShape: 'spreading',
      }),
  },
  {
    id: 'mangrove-coastal-tides',
    name: 'Mangue-vermelho Costeiro',
    subtitle: 'Raízes-escora arqueadas e copa esmeralda densa',
    tag: 'Costeira',
    accentColor: '#2c7848',
    buildRecipe: () =>
      buildCurated('mangrove', 'FG-SHOW-MANGROVE-01', {
        season: 'summer',
        growthYears: 44,
        rootExposure: 0.90,
        branchStart: 0.42,
        branchSpread: 1.22,
        crownShape: 'spreading',
      }),
  },
  {
    id: 'dragon-socotra-umbrella',
    name: 'Dragoeiro de Socotra',
    subtitle: 'Candelabro dicotômico em domo guarda-chuva',
    tag: 'Exótica',
    accentColor: '#4e8a74',
    buildRecipe: () =>
      buildCurated('dragon-tree', 'FG-SHOW-DRAGON-01', {
        season: 'summer',
        growthYears: 94,
        branchStart: 0.46,
        branchSpread: 1.20,
        crownShape: 'spreading',
      }),
  },
  {
    id: 'aspen-autumn-grove',
    name: 'Álamo Dourado de Montanha',
    subtitle: 'Casca branco-giz com lenticelas e copa dourada',
    tag: 'Outono',
    accentColor: '#cf9e24',
    buildRecipe: () =>
      buildCurated('aspen', 'FG-SHOW-ASPEN-GOLD', {
        season: 'autumn',
        growthYears: 38,
        branchStart: 0.46,
        branchSpread: 0.84,
        crownShape: 'columnar',
      }),
  },
  {
    id: 'cherry-sakura-spring',
    name: 'Cerejeira Sakura em Flor',
    subtitle: 'Corolas 3D rosadas na primavera em plena floração',
    tag: 'Floração',
    accentColor: '#e87ca6',
    buildRecipe: () =>
      buildCurated('oak', 'FG-SHOW-SAKURA-01', {
        ornamental: 'cherry',
        season: 'spring',
        bloomStage: 'bloom',
        flowerModel: 'corolla',
        flowerDensity: 0.96,
      }),
  },
  {
    id: 'ipe-golden-cerrado',
    name: 'Ipê-Amarelo do Cerrado',
    subtitle: 'Trombetas douradas 3D em copa aberta de primavera',
    tag: 'Floração',
    accentColor: '#eab308',
    buildRecipe: () =>
      buildCurated('oak', 'FG-SHOW-IPE-GOLD', {
        ornamental: 'ipe-yellow',
        season: 'spring',
        bloomStage: 'bloom',
        flowerModel: 'corolla',
        flowerDensity: 0.98,
      }),
  },
  {
    id: 'oak-storm-weathered',
    name: 'Carvalho de Tempestade',
    subtitle: 'Exemplar ancião fustigado por vento de outono',
    tag: 'Clima',
    accentColor: '#9c5228',
    buildRecipe: () =>
      buildCurated('oak', 'FG-SHOW-OAK-STORM', {
        season: 'autumn',
        age: 'old',
        growthYears: 90,
        condition: 'storm',
        curvature: 0.28,
        branchSpread: 1.14,
      }),
  },
  {
    id: 'bonsai-cozy-studio',
    name: 'Bonsai Estilizado Cozy',
    subtitle: 'Miniatura escultórica em vaso cerâmico no estilo Cartoon',
    tag: 'Cartoon',
    accentColor: '#45a87a',
    buildRecipe: () =>
      buildCurated(
        'bonsai',
        'FG-SHOW-BONSAI-COZY',
        {
          season: 'summer',
          curvature: 0.56,
          crownWidth: 1.24,
        },
        { style: 'cartoon' },
      ),
  },
  {
    id: 'giant-bamboo-grove',
    name: 'Bambu Gigante Oriental',
    subtitle: 'Colmos segmentados em feixe com tufos laminares',
    tag: 'Exótica',
    accentColor: '#569c3e',
    buildRecipe: () =>
      buildCurated('giant-bamboo', 'FG-SHOW-BAMBOO-01', {
        season: 'summer',
        growthYears: 42,
        curvature: 0.28,
        crownWidth: 0.96,
      }),
  },
  {
    id: 'kapok-amazon-emergent',
    name: 'Samaúma da Amazônia',
    subtitle: 'Emergente colossal com raízes tabulares altas',
    tag: 'Anciã',
    accentColor: '#3a7a42',
    buildRecipe: () =>
      buildCurated('kapok', 'FG-SHOW-KAPOK-01', {
        season: 'summer',
        age: 'old',
        growthYears: 115,
        rootExposure: 0.94,
        crownWidth: 1.38,
      }),
  },
  {
    id: 'umbrella-acacia-savanna',
    name: 'Acácia Guarda-Chuva',
    subtitle: 'Copa tabular aberta típica de savana africana',
    tag: 'Exótica',
    accentColor: '#7ca242',
    buildRecipe: () =>
      buildCurated('umbrella-acacia', 'FG-SHOW-ACACIA-SAV', {
        season: 'summer',
        age: 'old',
        growthYears: 76,
        crownWidth: 1.44,
      }),
  },
  {
    id: 'joshua-desert-mojave',
    name: 'Árvore-de-Josué (Mojave)',
    subtitle: 'Braços fibrosos bifurcados com rosetas espinhosas',
    tag: 'Survival',
    accentColor: '#98a66a',
    buildRecipe: () =>
      buildCurated('joshua-tree', 'FG-SHOW-JOSHUA-01', {
        season: 'summer',
        age: 'old',
        growthYears: 68,
        curvature: 0.38,
      }),
  },
  {
    id: 'charred-ashwood-survival',
    name: 'Árvore Queimada (Ashwood)',
    subtitle: 'Casca carbonizada com fendas em brasa e galhos partidos',
    tag: 'Survival',
    accentColor: '#c85020',
    buildRecipe: () =>
      buildCurated('charred-ashwood', 'FG-SHOW-CHARRED-01', {
        season: 'winter',
        age: 'old',
        health: 'dead',
        condition: 'charred',
      }),
  },
  {
    id: 'cocoa-cauliflorous-harvest',
    name: 'Cacaueiro Caulifloro',
    subtitle: 'Frutos sulcados brotando diretamente do tronco e galhos',
    tag: 'Floração',
    accentColor: '#c95c24',
    buildRecipe: () =>
      buildCurated('cocoa-tree', 'FG-SHOW-COCOA-01', {
        season: 'summer',
        growthYears: 36,
        density: 0.9,
      }),
  },
] as const;

export function findCuratedTreeRecipe(id: string): CuratedTreeRecipeEntry | undefined {
  return CURATED_TREE_RECIPES.find(entry => entry.id === id);
}

/**
 * Deterministically derives a clean alternate seed string for A/B seed comparison.
 */
export function deriveCompareSeed(baseSeed: string, variantIndex = 1): string {
  const normalized = baseSeed.trim() || 'FLORA-SEED';
  const rng = createAssetRandom(deriveAssetSeed(normalized, `compare-ab-${variantIndex}`));
  const suffix = Math.floor(1000 + rng() * 8999).toString(10);
  const stem = normalized.replace(/-B\d+$/i, '').slice(0, 48);
  return `${stem}-B${suffix}`;
}

/**
 * Builds a deterministic side-by-side comparison plan from the active tree recipe.
 * Slot 0 is always the live active tree at offsetIndex 0; companion slots sit along +X.
 */
export function buildCompareAbPlan(
  baseRecipe: TreeRecipe,
  mode: TreeCompareAbMode,
  companionSeedOverride?: string,
): TreeCompareAbPlan {
  const companionSeed = (companionSeedOverride?.trim() || deriveCompareSeed(baseRecipe.seed, 1)).slice(0, 64);
  const modeSpec = TREE_COMPARE_AB_MODES.find(spec => spec.id === mode) ?? TREE_COMPARE_AB_MODES[0]!;

  if (mode === 'seed') {
    const variantB = parseTreeRecipe({
      ...baseRecipe,
      seed: companionSeed,
    });
    return {
      mode,
      modeLabel: modeSpec.label,
      companionSeed,
      slots: [
        {
          id: 'active',
          label: `A · ${baseRecipe.seed}`,
          recipe: baseRecipe,
          offsetIndex: 0,
          isPrimary: true,
          canAdopt: false,
        },
        {
          id: 'seed-b',
          label: `B · ${companionSeed}`,
          recipe: variantB,
          offsetIndex: 1,
          isPrimary: false,
          canAdopt: true,
        },
      ],
    };
  }

  if (mode === 'seasons') {
    const activeSeason = baseRecipe.parameters.season;
    const otherSeasons = (['spring', 'summer', 'autumn', 'winter'] as const).filter(
      season => season !== activeSeason,
    );
    const companionLod: 0 | 1 | 2 = baseRecipe.lod === 0 ? 1 : baseRecipe.lod;
    return {
      mode,
      modeLabel: modeSpec.label,
      companionSeed,
      slots: [
        {
          id: `season-${activeSeason}`,
          label: `${SEASON_LABELS[activeSeason]} (Atual)`,
          recipe: baseRecipe,
          offsetIndex: 0,
          isPrimary: true,
          canAdopt: false,
        },
        ...otherSeasons.map((season, idx) => ({
          id: `season-${season}`,
          label: SEASON_LABELS[season],
          recipe: parseTreeRecipe({
            ...baseRecipe,
            lod: companionLod,
            parameters: {
              ...baseRecipe.parameters,
              season,
            },
          }),
          offsetIndex: idx + 1,
          isPrimary: false,
          canAdopt: true,
        })),
      ],
    };
  }

  if (mode === 'growth') {
    const companionLod: 0 | 1 | 2 = baseRecipe.lod === 0 ? 1 : baseRecipe.lod;
    const stages = [
      { id: 'sapling', label: 'Muda (8a)', growthYears: 8, age: 'young' as const },
      { id: 'young', label: 'Jovem (24a)', growthYears: 24, age: 'young' as const },
      { id: 'mature', label: 'Madura (58a)', growthYears: 58, age: 'adult' as const },
      { id: 'ancient', label: 'Anciã (105a)', growthYears: 105, age: 'old' as const },
    ];
    const currentYears = baseRecipe.parameters.growthYears ?? (
      baseRecipe.parameters.age === 'young' ? 18 : baseRecipe.parameters.age === 'old' ? 92 : 52
    );
    const closestIdx = stages.reduce(
      (best, stage, idx) =>
        Math.abs(stage.growthYears - currentYears) < Math.abs(stages[best]!.growthYears - currentYears) ? idx : best,
      0,
    );
    const companionStages = stages.filter((_, idx) => idx !== closestIdx);
    return {
      mode,
      modeLabel: modeSpec.label,
      companionSeed,
      slots: [
        {
          id: 'growth-active',
          label: `Atual (${Math.round(currentYears)}a)`,
          recipe: baseRecipe,
          offsetIndex: 0,
          isPrimary: true,
          canAdopt: false,
        },
        ...companionStages.map((stage, idx) => ({
          id: `growth-${stage.id}`,
          label: stage.label,
          recipe: parseTreeRecipe({
            ...baseRecipe,
            lod: companionLod,
            parameters: {
              ...baseRecipe.parameters,
              age: stage.age,
              growthYears: stage.growthYears,
            },
          }),
          offsetIndex: idx + 1,
          isPrimary: false,
          canAdopt: true,
        })),
      ],
    };
  }

  if (mode === 'climate') {
    const activeCond = baseRecipe.parameters.condition ?? 'none';
    const candidates: readonly { id: 'none' | 'snow' | 'moss'; label: string }[] = [
      { id: 'none', label: 'Natural' },
      { id: 'snow', label: 'Neve' },
      { id: 'moss', label: 'Musgo Úmido' },
    ];
    const companions = candidates.filter(entry => entry.id !== activeCond).slice(0, 2);
    const activeLabel = activeCond === 'none'
      ? 'Natural (Atual)'
      : activeCond === 'snow'
        ? 'Neve (Atual)'
        : activeCond === 'moss'
          ? 'Musgo (Atual)'
          : `Atual (${activeCond})`;
    const companionLod: 0 | 1 | 2 = baseRecipe.lod === 0 ? 1 : baseRecipe.lod;
    return {
      mode,
      modeLabel: modeSpec.label,
      companionSeed,
      slots: [
        {
          id: `climate-${activeCond}`,
          label: activeLabel,
          recipe: baseRecipe,
          offsetIndex: 0,
          isPrimary: true,
          canAdopt: false,
        },
        ...companions.map((entry, idx) => ({
          id: `climate-${entry.id}`,
          label: entry.label,
          recipe: parseTreeRecipe({
            ...baseRecipe,
            lod: companionLod,
            parameters: {
              ...baseRecipe.parameters,
              condition: entry.id,
            },
          }),
          offsetIndex: idx + 1,
          isPrimary: false,
          canAdopt: true,
        })),
      ],
    };
  }

  // mode === 'style': PBR Estúdio vs Cartoon Cozy
  const otherStyle = baseRecipe.style === 'cartoon' ? 'faceted' : 'cartoon';
  const activeStyleLabel = baseRecipe.style === 'cartoon' ? 'Cartoon Cozy (Atual)' : 'PBR Estúdio (Atual)';
  const otherStyleLabel = otherStyle === 'cartoon' ? 'Cartoon Cozy' : 'PBR Estúdio';
  return {
    mode,
    modeLabel: modeSpec.label,
    companionSeed,
    slots: [
      {
        id: `style-${baseRecipe.style}`,
        label: activeStyleLabel,
        recipe: baseRecipe,
        offsetIndex: 0,
        isPrimary: true,
        canAdopt: false,
      },
      {
        id: `style-${otherStyle}`,
        label: otherStyleLabel,
        recipe: parseTreeRecipe({
          ...baseRecipe,
          style: otherStyle,
        }),
        offsetIndex: 1,
        isPrimary: false,
        canAdopt: true,
      },
    ],
  };
}
