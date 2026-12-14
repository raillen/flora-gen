/**
 * Curated botanical palette library and appearance-only change detectors (FG-039).
 * Pure module: zero DOM and zero Three.js dependencies.
 */

import type { NaturePropRecipe } from './nature-prop';
import type { ShrubRecipe } from './shrub';
import type { TreeRecipe } from './tree';

export interface BotanicalPalette {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly barkColor: string;
  readonly leafColor: string;
  readonly flowerColor: string;
  readonly surfaceRoughness: number;
}

export const BOTANICAL_PALETTES: readonly BotanicalPalette[] = [
  {
    id: 'atlantic-forest',
    name: 'Mata Atlântica',
    description: 'Folhagem verde profunda, casca úmida escura e acento creme-ouro.',
    barkColor: '#4a382c',
    leafColor: '#2f6829',
    flowerColor: '#f5d24c',
    surfaceRoughness: 0.68,
  },
  {
    id: 'spring-bloom',
    name: 'Primavera Viva',
    description: 'Brotos verde-claro luminosos com floração rosa vibrante.',
    barkColor: '#5c4636',
    leafColor: '#589438',
    flowerColor: '#f03e8e',
    surfaceRoughness: 0.58,
  },
  {
    id: 'golden-autumn',
    name: 'Outono Dourado',
    description: 'Copa âmbar-cobre aquecida com madeira seca acinzentada.',
    barkColor: '#59483b',
    leafColor: '#c96f24',
    flowerColor: '#e8a828',
    surfaceRoughness: 0.78,
  },
  {
    id: 'cerrado-dry',
    name: 'Cerrado Dourado',
    description: 'Folhas verde-oliva secas, casca clara tortuosa e florada amarela.',
    barkColor: '#75604b',
    leafColor: '#7c8f38',
    flowerColor: '#f5c400',
    surfaceRoughness: 0.84,
  },
  {
    id: 'botanical-pastel',
    name: 'Jardim Pastel',
    description: 'Folhagem glauca suave e pétalas lilás-lavanda de jardim.',
    barkColor: '#6b5c52',
    leafColor: '#528066',
    flowerColor: '#9b74e8',
    surfaceRoughness: 0.64,
  },
  {
    id: 'alpine-evergreen',
    name: 'Bosque Alpino',
    description: 'Verde-pinho frio, casca marrom-avermelhada e acento marfim.',
    barkColor: '#4f3528',
    leafColor: '#295738',
    flowerColor: '#f6f2e8',
    surfaceRoughness: 0.74,
  },
] as const;

export function findBotanicalPalette(id: string): BotanicalPalette | undefined {
  return BOTANICAL_PALETTES.find(palette => palette.id === id);
}

const TREE_APPEARANCE_ONLY_KEYS = new Set<string>([
  'leafColor',
  'barkColor',
  'flowerColor',
  'surfaceRoughness',
  'leafTransmission',
  'flowerTransmission',
  'leafShape',
  'leafMargin',
]);

const SHRUB_APPEARANCE_ONLY_KEYS = new Set<string>([
  'leafColor',
  'barkColor',
  'flowerColor',
  'surfaceRoughness',
  'foliageTranslucency',
]);

const PROP_APPEARANCE_ONLY_KEYS = new Set<string>([
  'primaryColor',
  'secondaryColor',
  'accentColor',
  'surfaceRoughness',
]);

function areRecordsEqualExcept(
  previous: Record<string, unknown>,
  next: Record<string, unknown>,
  ignoredKeys: ReadonlySet<string>,
): boolean {
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
  for (const key of keys) {
    if (ignoredKeys.has(key)) continue;
    if (previous[key] !== next[key]) return false;
  }
  return true;
}

/**
 * Returns true when two TreeRecipes share identical structural topology, style, and LOD
 * and differ only in organ colors, roughness, or translucency (no geometry rebuild needed).
 */
export function isAppearanceOnlyTreeChange(previous: TreeRecipe, next: TreeRecipe): boolean {
  if (
    previous.generatorId !== next.generatorId
    || previous.generatorVersion !== next.generatorVersion
    || previous.style !== next.style
    || previous.seed !== next.seed
    || previous.lod !== next.lod
    || JSON.stringify(previous.styleOptions ?? null) !== JSON.stringify(next.styleOptions ?? null)
  ) {
    return false;
  }

  return areRecordsEqualExcept(
    previous.parameters as unknown as Record<string, unknown>,
    next.parameters as unknown as Record<string, unknown>,
    TREE_APPEARANCE_ONLY_KEYS,
  );
}

/**
 * Returns true when two ShrubRecipes share identical structural topology, style, and LOD
 * and differ only in organ colors, roughness, or translucency.
 */
export function isAppearanceOnlyShrubChange(previous: ShrubRecipe, next: ShrubRecipe): boolean {
  if (
    previous.generatorId !== next.generatorId
    || previous.generatorVersion !== next.generatorVersion
    || previous.style !== next.style
    || previous.seed !== next.seed
    || previous.lod !== next.lod
    || previous.foliageMode !== next.foliageMode
    || JSON.stringify(previous.styleOptions ?? null) !== JSON.stringify(next.styleOptions ?? null)
    || JSON.stringify(previous.boxwood ?? null) !== JSON.stringify(next.boxwood ?? null)
    || JSON.stringify(previous.botany ?? null) !== JSON.stringify(next.botany ?? null)
    || JSON.stringify(previous.refinement ?? null) !== JSON.stringify(next.refinement ?? null)
  ) {
    return false;
  }

  return areRecordsEqualExcept(
    previous.parameters as unknown as Record<string, unknown>,
    next.parameters as unknown as Record<string, unknown>,
    SHRUB_APPEARANCE_ONLY_KEYS,
  );
}

/**
 * Returns true when two NaturePropRecipes share identical structural geometry and LOD
 * and differ only in surface/foliage/petal colors or roughness.
 */
export function isAppearanceOnlyPropChange(
  previous: NaturePropRecipe,
  next: NaturePropRecipe,
): boolean {
  if (
    previous.generatorId !== next.generatorId
    || previous.generatorVersion !== next.generatorVersion
    || previous.category !== next.category
    || previous.style !== next.style
    || previous.seed !== next.seed
    || previous.lod !== next.lod
  ) {
    return false;
  }

  return areRecordsEqualExcept(
    previous.parameters as unknown as Record<string, unknown>,
    next.parameters as unknown as Record<string, unknown>,
    PROP_APPEARANCE_ONLY_KEYS,
  );
}

export function applyPaletteToTreeRecipe(recipe: TreeRecipe, palette: BotanicalPalette): TreeRecipe {
  return {
    ...recipe,
    parameters: {
      ...recipe.parameters,
      barkColor: palette.barkColor,
      leafColor: palette.leafColor,
      flowerColor: palette.flowerColor,
      surfaceRoughness: palette.surfaceRoughness,
    },
  };
}

export function applyPaletteToShrubRecipe(recipe: ShrubRecipe, palette: BotanicalPalette): ShrubRecipe {
  return {
    ...recipe,
    parameters: {
      ...recipe.parameters,
      barkColor: palette.barkColor,
      leafColor: palette.leafColor,
      flowerColor: palette.flowerColor,
      surfaceRoughness: palette.surfaceRoughness,
    },
  };
}

export function applyPaletteToPropRecipe(
  recipe: NaturePropRecipe,
  palette: BotanicalPalette,
): NaturePropRecipe {
  return {
    ...recipe,
    parameters: {
      ...recipe.parameters,
      primaryColor: palette.flowerColor,
      secondaryColor: palette.leafColor,
      accentColor: palette.barkColor,
      surfaceRoughness: palette.surfaceRoughness,
    },
  };
}
