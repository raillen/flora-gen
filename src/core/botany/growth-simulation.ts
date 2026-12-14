/**
 * Continuous botanical tree growth simulation, non-destructive environmental conditions,
 * and game-engine triangle budget profiles.
 *
 * Pure domain module (zero DOM, zero Three.js dependencies).
 * Algorithmic inspiration: MIT-licensed `SamG-Coder/ProcThreeTree`
 * (`src/growth.js`, `src/conditions.js`, `src/lod.js`), redesigned in strict TypeScript
 * to operate non-destructively over Flora Gen's versioned `TreeRecipe`.
 */

import type { AssetLod } from '../../model/assets/contract';
import {
  environmentalConditions,
  treeBudgetProfiles,
} from '../../model/assets/tree';
import type {
  EnvironmentalCondition,
  TreeAge,
  TreeBudgetProfile,
  TreeParameters,
  TreeRecipe,
} from '../../model/assets/tree';

export const ENVIRONMENTAL_CONDITIONS = environmentalConditions;
export const TREE_BUDGET_PROFILES = treeBudgetProfiles;
export type { EnvironmentalCondition, TreeBudgetProfile };

export interface EnvironmentalConditionMeta {
  readonly id: EnvironmentalCondition;
  readonly label: string;
  readonly description: string;
}

export const ENVIRONMENTAL_CONDITION_CATALOG: readonly EnvironmentalConditionMeta[] = [
  { id: 'none', label: 'Natural', description: 'Sem alteração climática ou desgaste.' },
  { id: 'snow', label: 'Neve', description: 'Acúmulo geométrico de neve nas faces voltadas para cima.' },
  { id: 'moss', label: 'Musgo Úmido', description: 'Deposição aveludada de musgo na base e galhos sombreados.' },
  { id: 'storm', label: 'Tempestade', description: 'Copa inclinada pelo vento e folhagem rarefeita.' },
  { id: 'lightning', label: 'Atingida por Raio', description: 'Fissura marcada no tronco, topo fraturado e copa reduzida.' },
  { id: 'charred', label: 'Queimada', description: 'Casca carbonizada fosca e galhos secos sem folhas.' },
  { id: 'pruned', label: 'Podada (Urbana)', description: 'Ramos inferiores limpos e copa compacta estruturada.' },
  { id: 'dead', label: 'Seca / Morta', description: 'Madeira desidratada acinzentada sem folhagem ou flores.' },
];

export interface TreeBudgetProfileSpec {
  readonly id: TreeBudgetProfile;
  readonly label: string;
  readonly targetLod: AssetLod;
  readonly woodResolutionScale: number;
  readonly densityScale: number;
  readonly crownFillScale: number;
  readonly description: string;
}

export const TREE_BUDGET_PROFILE_SPECS: Record<TreeBudgetProfile, TreeBudgetProfileSpec> = {
  studio: {
    id: 'studio',
    label: 'Estúdio (Hero)',
    targetLod: 0,
    woodResolutionScale: 1,
    densityScale: 1,
    crownFillScale: 1,
    description: 'Máxima fidelidade botânica para close-up e renderização.',
  },
  game: {
    id: 'game',
    label: 'Game (Tempo Real)',
    targetLod: 1,
    woodResolutionScale: 0.75,
    densityScale: 0.88,
    crownFillScale: 0.82,
    description: 'Equilíbrio ideal de triângulos para Unity, Godot e Unreal.',
  },
  mobile: {
    id: 'mobile',
    label: 'Mobile / Web Leve',
    targetLod: 2,
    woodResolutionScale: 0.55,
    densityScale: 0.72,
    crownFillScale: 0.65,
    description: 'Orçamento enxuto para florestas densas e dispositivos móveis.',
  },
};

export interface GrowthSiteEnvironment {
  /** Tree age in years [1..120]. */
  readonly ageYears: number;
  /** Ambient sunlight availability [0.2..1]. Defaults to 0.85. */
  readonly sunlight?: number;
  /** Prevailing wind exposure [0..1]. Defaults to 0.25. */
  readonly windExposure?: number;
  /** Soil moisture & fertility [0.2..1]. Defaults to 0.78. */
  readonly fertility?: number;
}

export type GrowthStageLabel = 'Muda' | 'Jovem' | 'Madura' | 'Anciã';

export interface GrowthSimulationResult {
  readonly ageYears: number;
  readonly maturity: number;
  readonly stage: GrowthStageLabel;
  readonly ageTier: TreeAge;
  readonly heightMultiplier: number;
  readonly trunkRadiusMultiplier: number;
  readonly crownWidthMultiplier: number;
  readonly densityMultiplier: number;
  readonly rootExposureBoost: number;
  readonly curvatureBoost: number;
  readonly barkReliefBoost: number;
  readonly stress: number;
}

export interface SurfaceConditionProfile {
  readonly condition: EnvironmentalCondition;
  readonly snowAmount: number;
  readonly mossAmount: number;
  readonly charAmount: number;
  readonly lightningScar: number;
  readonly roughnessOffset: number;
  readonly leanOffset: number;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/**
 * Integrates annual tree growth from year 1 up to `ageYears` (1..120) with logistic
 * height saturation, ongoing cambial trunk thickening, and environmental stress/lean.
 */
export function simulateTreeGrowth(env: GrowthSiteEnvironment): GrowthSimulationResult {
  const ageYears = Math.round(clamp(env.ageYears, 1, 120));
  const sunlight = clamp(env.sunlight ?? 0.85, 0.2, 1);
  const windExposure = clamp(env.windExposure ?? 0.25, 0, 1);
  const fertility = clamp(env.fertility ?? 0.78, 0.2, 1);

  const vigor = 0.45 + 0.35 * sunlight + 0.20 * fertility;
  const stress = clamp((1 - fertility) * 0.45 + (1 - sunlight) * 0.30 + windExposure * 0.35, 0, 1);

  // Discrete annual integration (1 step/year) matching natural sapling -> mature -> ancient curves.
  let heightAcc = 0.24;
  let girthAcc = 0.20;
  let crownAcc = 0.42;

  for (let year = 1; year <= ageYears; year++) {
    const heightHeadroom = Math.max(0.02, 1.24 - heightAcc);
    const annualHeight = heightHeadroom * 0.052 * vigor * (1 - windExposure * 0.18);
    heightAcc += annualHeight;

    // Trunk girth keeps thickening through old age (secondary cambial growth).
    const annualGirth = (0.015 / (1 + year * 0.034)) * (0.75 + 0.35 * fertility + 0.18 * windExposure);
    girthAcc += annualGirth;

    // Crown broadens strongly once the tree clears sapling height.
    const crownHeadroom = Math.max(0.02, 1.32 - crownAcc);
    const annualCrown = crownHeadroom * (year < 10 ? 0.032 : 0.045) * (0.65 + 0.45 * sunlight);
    crownAcc += annualCrown;
  }

  // Reference baseline: 35 years equals ~1.0x adult preset dimensions.
  const maturity = clamp(ageYears / 90, 0, 1);
  const stage: GrowthStageLabel =
    ageYears < 10 ? 'Muda' : ageYears < 30 ? 'Jovem' : ageYears < 75 ? 'Madura' : 'Anciã';
  const ageTier: TreeAge = ageYears < 18 ? 'young' : ageYears >= 70 ? 'old' : 'adult';

  return {
    ageYears,
    maturity,
    stage,
    ageTier,
    heightMultiplier: clamp(heightAcc / 0.96, 0.34, 1.32),
    trunkRadiusMultiplier: clamp(girthAcc / 0.56, 0.32, 1.68),
    crownWidthMultiplier: clamp(crownAcc / 0.98, 0.55, 1.32),
    densityMultiplier: clamp(0.68 + 0.38 * Math.min(1, ageYears / 35) - stress * 0.14, 0.48, 1.08),
    rootExposureBoost: clamp((ageYears - 20) / 100, 0, 0.45),
    curvatureBoost: clamp(windExposure * 0.32 * Math.min(1, ageYears / 40) + (ageYears > 65 ? 0.08 : 0), 0, 0.42),
    barkReliefBoost: clamp((ageYears - 15) / 85, -0.25, 0.35),
    stress,
  };
}

/** Resolves surface-level visual & geometric deposition weights for a given environmental condition. */
export function resolveSurfaceConditionProfile(condition: EnvironmentalCondition = 'none'): SurfaceConditionProfile {
  switch (condition) {
    case 'snow':
      return { condition, snowAmount: 1.0, mossAmount: 0, charAmount: 0, lightningScar: 0, roughnessOffset: -0.08, leanOffset: 0.04 };
    case 'moss':
      return { condition, snowAmount: 0, mossAmount: 1.0, charAmount: 0, lightningScar: 0, roughnessOffset: 0.06, leanOffset: 0 };
    case 'storm':
      return { condition, snowAmount: 0, mossAmount: 0.12, charAmount: 0, lightningScar: 0, roughnessOffset: 0.04, leanOffset: 0.36 };
    case 'lightning':
      return { condition, snowAmount: 0, mossAmount: 0, charAmount: 0.48, lightningScar: 1.0, roughnessOffset: 0.12, leanOffset: 0.10 };
    case 'charred':
      return { condition, snowAmount: 0, mossAmount: 0, charAmount: 1.0, lightningScar: 0.35, roughnessOffset: 0.16, leanOffset: 0.05 };
    case 'pruned':
      return { condition, snowAmount: 0, mossAmount: 0, charAmount: 0, lightningScar: 0, roughnessOffset: 0, leanOffset: -0.08 };
    case 'dead':
      return { condition, snowAmount: 0, mossAmount: 0.15, charAmount: 0, lightningScar: 0, roughnessOffset: 0.12, leanOffset: 0.08 };
    case 'none':
    default:
      return { condition: 'none', snowAmount: 0, mossAmount: 0, charAmount: 0, lightningScar: 0, roughnessOffset: 0, leanOffset: 0 };
  }
}

/**
 * Produces a non-destructive effective `TreeRecipe` applying optional continuous growth age,
 * environmental condition, and mesh budget profile without ever mutating the saved base recipe.
 *
 * When `condition === 'none'` (or undefined), `growthYears === undefined`, and
 * `budgetProfile === 'studio'` (or undefined), returns the exact input recipe untouched so
 * legacy V1–V10 determinism remains bit-for-bit identical.
 */
export function resolveEffectiveTreeRecipe(recipe: TreeRecipe): {
  readonly effectiveRecipe: TreeRecipe;
  readonly surfaceProfile: SurfaceConditionProfile;
  readonly growth?: GrowthSimulationResult;
} {
  const condition = recipe.parameters.condition ?? 'none';
  const growthYears = recipe.parameters.growthYears;
  const budgetProfile = recipe.parameters.budgetProfile ?? 'studio';
  const surfaceProfile = resolveSurfaceConditionProfile(condition);

  if (condition === 'none' && growthYears === undefined && budgetProfile === 'studio') {
    return { effectiveRecipe: recipe, surfaceProfile };
  }

  let params: TreeParameters = { ...recipe.parameters };
  let lod: AssetLod = recipe.lod;
  let growth: GrowthSimulationResult | undefined;

  // 1. Continuous annual growth simulation (when explicit age in years is provided)
  if (growthYears !== undefined) {
    growth = simulateTreeGrowth({
      ageYears: growthYears,
      windExposure: condition === 'storm' ? 0.85 : 0.25,
    });
    const nextHeight = clamp(params.height * growth.heightMultiplier, params.form === 'shrub' ? 0.5 : 1.5, 12);
    const maxTrunkForHeight = nextHeight * 0.118;
    const nextTrunk = clamp(params.trunkRadius * growth.trunkRadiusMultiplier, 0.06, Math.min(0.9, maxTrunkForHeight));
    params = {
      ...params,
      age: growth.ageTier,
      height: nextHeight,
      trunkRadius: nextTrunk,
      crownWidth: clamp(params.crownWidth * growth.crownWidthMultiplier, 0.45, 1.5),
      density: clamp(params.density * growth.densityMultiplier, 0.2, 1),
      rootExposure: clamp(params.rootExposure + growth.rootExposureBoost, 0, 1),
      curvature: clamp(params.curvature + growth.curvatureBoost, 0, 1),
      ...(recipe.generatorVersion >= 4 && params.barkRelief !== undefined
        ? { barkRelief: clamp(params.barkRelief + growth.barkReliefBoost, 0, 1) }
        : {}),
    };
  }

  // 2. Non-destructive environmental condition parameter adjustments
  if (condition === 'snow') {
    params = {
      ...params,
      curvature: clamp(params.curvature + 0.06, 0, 1),
      ...(recipe.generatorVersion >= 4 ? { leafDensity: clamp((params.leafDensity ?? 1) * 0.86, 0, 1) } : {}),
    };
  } else if (condition === 'moss') {
    params = {
      ...params,
      ...(recipe.generatorVersion >= 4 ? { moss: clamp(Math.max(params.moss ?? 0.15, 0.85), 0, 1) } : {}),
      ...(recipe.generatorVersion >= 7 ? { lichen: clamp(Math.max(params.lichen ?? 0.15, 0.58), 0, 1) } : {}),
    };
  } else if (condition === 'storm') {
    params = {
      ...params,
      curvature: clamp(Math.max(params.curvature, 0.34) + 0.34, 0, 1),
      density: clamp(params.density * 0.82, 0.2, 1),
      ...(recipe.generatorVersion >= 4
        ? {
            asymmetry: clamp(Math.max(params.asymmetry ?? 0.3, 0.78), 0, 1),
            leafDensity: clamp((params.leafDensity ?? 1) * 0.62, 0, 1),
          }
        : {}),
    };
  } else if (condition === 'lightning') {
    params = {
      ...params,
      health: 'dry',
      density: clamp(params.density * 0.68, 0.2, 1),
      ...(recipe.generatorVersion >= 4
        ? {
            asymmetry: clamp(Math.max(params.asymmetry ?? 0.3, 0.82), 0, 1),
            leafDensity: clamp((params.leafDensity ?? 1) * 0.42, 0, 1),
            flowerDensity: clamp((params.flowerDensity ?? 0.85) * 0.25, 0, 1),
          }
        : {}),
      ...(recipe.generatorVersion >= 7 ? { barkFissures: clamp(Math.max(params.barkFissures ?? 0.75, 0.96), 0, 1) } : {}),
    };
  } else if (condition === 'charred') {
    params = {
      ...params,
      health: 'dead',
      density: clamp(params.density * 0.76, 0.2, 1),
      ...(recipe.generatorVersion >= 4 ? { leafDensity: 0, flowerDensity: 0, moss: 0 } : {}),
      ...(recipe.generatorVersion >= 7 ? { barkFissures: 1, lichen: 0 } : {}),
    };
  } else if (condition === 'pruned') {
    params = {
      ...params,
      crownWidth: clamp(params.crownWidth * 0.82, 0.45, 1.5),
      curvature: clamp(params.curvature * 0.45, 0, 1),
      ...(recipe.generatorVersion >= 4
        ? {
            branchStart: clamp(Math.max(params.branchStart ?? 0.32, 0.50), 0.15, 0.70),
            asymmetry: clamp((params.asymmetry ?? 0.3) * 0.35, 0, 1),
            crownShape: 'rounded',
          }
        : {}),
    };
  } else if (condition === 'dead') {
    params = {
      ...params,
      health: 'dead',
      ...(recipe.generatorVersion >= 4 ? { leafDensity: 0, flowerDensity: 0 } : {}),
      ...(recipe.generatorVersion >= 7 ? { lichen: clamp(Math.max(params.lichen ?? 0.15, 0.48), 0, 1) } : {}),
    };
  }

  // 3. Budget profile optimization (Game / Mobile)
  if (budgetProfile !== 'studio') {
    const spec = TREE_BUDGET_PROFILE_SPECS[budgetProfile];
    lod = Math.max(lod, spec.targetLod) as AssetLod;
    params = {
      ...params,
      density: clamp(params.density * spec.densityScale, 0.2, 1),
      ...(recipe.generatorVersion >= 8
        ? {
            woodResolution: Math.max(
              48,
              Math.min(112, Math.round((params.woodResolution ?? 88) * spec.woodResolutionScale / 4) * 4),
            ),
          }
        : {}),
      ...(recipe.generatorVersion >= 9
        ? { crownFill: clamp((params.crownFill ?? 0.65) * spec.crownFillScale, 0, 1) }
        : {}),
    };
  }

  return {
    effectiveRecipe: {
      ...recipe,
      lod,
      parameters: params,
    },
    surfaceProfile,
    growth,
  };
}
