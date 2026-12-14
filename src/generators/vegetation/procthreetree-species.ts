import { clamp } from '../../core/geometry/vector';
import type {
  EnvironmentalCondition,
  OrnamentalPreset,
  TreeBudgetProfile,
  TreeRecipe,
  TreeSpecies,
} from '../../model/assets/tree';
import {
  crownDefaultsV9,
  fusionDefaultsV8,
  isConiferSpecies,
  vegetationDefaults,
  woodDefaultsV7,
} from '../../model/assets/tree';

export type ProcThreeTreeLeafKind =
  | 'oak'
  | 'maple'
  | 'fan'
  | 'round'
  | 'diamond'
  | 'lance'
  | 'ovate'
  | 'ellipse'
  | 'palmate'
  | 'bipinnate'
  | 'needle'
  | 'pine'
  | 'scale';

export type ProcThreeTreeArrangement = 'spiral' | 'opposite' | 'alternate' | 'whorled';

export type ProcThreeTreeHabit =
  | 'broadleaf'
  | 'weeping'
  | 'conifer-cone'
  | 'conifer-pine'
  | 'conifer-flame'
  | 'conifer-araucaria'
  | 'conifer-tabular'
  | 'conifer-sequoia'
  | 'baobab'
  | 'banyan'
  | 'mangrove'
  | 'olive'
  | 'eucalyptus'
  | 'multi-stem';

export interface ProcThreeTreeSpeciesRule {
  habit: ProcThreeTreeHabit;
  leafKind: ProcThreeTreeLeafKind;
  arrangement: ProcThreeTreeArrangement;
  whorlSize: number;
  evergreen: boolean;
  branches: number;
  forks: number;
  shoots: number;
  start: number;
  spread: number;
  lift: number;
  bend: number;
  twist: number;
  droop: number;
  flare: number;
  density: number;
  leafSize: number;
  leafWidth: number;
  leafFold: number;
  leafCup: number;
  leafCurl: number;
  leafTwist: number;
  buttress: number;
  bottleBulge: number;
  multiLeaderCount: number;
  surfaceRootStrength: number;
  shootAspect: number;
  shootScale: number;
  redPetiole?: boolean;
}

export interface ResolvedProcThreeTreeConfig {
  rule: ProcThreeTreeSpeciesRule;
  species: TreeSpecies;
  ornamental?: OrnamentalPreset;
  height: number;
  radius: number;
  branches: number;
  forks: number;
  shoots: number;
  start: number;
  spread: number;
  lift: number;
  bend: number;
  twist: number;
  droop: number;
  flare: number;
  asymmetry: number;
  leafDensity: number;
  leafSize: number;
  leafWidth: number;
  leafFold: number;
  leafCup: number;
  leafCurl: number;
  leafTwist: number;
  rootExposure: number;
  rootCount: number;
  rootLength: number;
  junctionBlend: number;
  woodResolution: number;
  branchVariation: number;
  crownFill: number;
  crownLobes: number;
  crownDepth: number;
  crownGap: number;
  condition: EnvironmentalCondition;
  barkScale: number;
  weathering: number;
  moss: number;
  lod: 0 | 1 | 2;
  budgetProfile: TreeBudgetProfile;
  leafRows: 2 | 3;
  hasFoliage: boolean;
  isConifer: boolean;
  emitPetioles: boolean;
}

const DEFAULT_RULE: ProcThreeTreeSpeciesRule = {
  habit: 'broadleaf',
  leafKind: 'oak',
  arrangement: 'spiral',
  whorlSize: 1,
  evergreen: false,
  branches: 15,
  forks: 5,
  shoots: 6,
  start: 0.28,
  spread: 0.56,
  lift: 0.48,
  bend: 0.55,
  twist: 0.62,
  droop: 0.14,
  flare: 0.65,
  density: 1.15,
  leafSize: 0.042,
  leafWidth: 0.36,
  leafFold: 0.18,
  leafCup: 0.12,
  leafCurl: 0.14,
  leafTwist: 0.08,
  buttress: 0.25,
  bottleBulge: 0,
  multiLeaderCount: 1,
  surfaceRootStrength: 0.65,
  shootAspect: 1,
  shootScale: 1,
};

const SPECIES_RULES: Readonly<Record<TreeSpecies, ProcThreeTreeSpeciesRule>> = {
  oak: {
    ...DEFAULT_RULE,
    habit: 'broadleaf',
    leafKind: 'oak',
    branches: 15,
    forks: 5,
    shoots: 6,
    start: 0.25,
    spread: 0.64,
    lift: 0.48,
    bend: 0.68,
    twist: 0.74,
    droop: 0.12,
    flare: 0.78,
    density: 1.18,
    leafSize: 0.041,
    leafWidth: 0.36,
    buttress: 0.42,
    surfaceRootStrength: 0.82,
  },
  maple: {
    ...DEFAULT_RULE,
    habit: 'broadleaf',
    leafKind: 'maple',
    arrangement: 'opposite',
    branches: 15,
    forks: 5,
    shoots: 6,
    start: 0.24,
    spread: 0.56,
    lift: 0.58,
    bend: 0.36,
    twist: 0.52,
    droop: 0.10,
    flare: 0.58,
    density: 1.22,
    leafSize: 0.046,
    leafWidth: 0.48,
    leafFold: 0.14,
    leafCup: 0.10,
    redPetiole: true,
  },
  willow: {
    ...DEFAULT_RULE,
    habit: 'weeping',
    leafKind: 'lance',
    arrangement: 'alternate',
    branches: 14,
    forks: 5,
    shoots: 6,
    start: 0.26,
    spread: 0.64,
    lift: 0.50,
    bend: 0.52,
    twist: 0.48,
    droop: 0.84,
    flare: 0.62,
    density: 1.32,
    leafSize: 0.046,
    leafWidth: 0.15,
    leafFold: 0.10,
    leafCurl: 0.22,
    surfaceRootStrength: 0.55,
  },
  birch: {
    ...DEFAULT_RULE,
    habit: 'multi-stem',
    leafKind: 'diamond',
    branches: 16,
    forks: 5,
    shoots: 5,
    start: 0.22,
    spread: 0.36,
    lift: 0.54,
    bend: 0.24,
    twist: 0.38,
    droop: 0.44,
    flare: 0.32,
    density: 1.05,
    leafSize: 0.036,
    leafWidth: 0.36,
    multiLeaderCount: 2,
    surfaceRootStrength: 0.32,
    redPetiole: true,
  },
  ginkgo: {
    ...DEFAULT_RULE,
    habit: 'broadleaf',
    leafKind: 'fan',
    arrangement: 'whorled',
    whorlSize: 4,
    branches: 14,
    forks: 5,
    shoots: 5,
    start: 0.28,
    spread: 0.46,
    lift: 0.56,
    bend: 0.22,
    twist: 0.42,
    droop: 0.10,
    flare: 0.46,
    density: 1.08,
    leafSize: 0.040,
    leafWidth: 0.50,
    leafFold: 0.12,
    leafCup: 0.16,
  },
  aspen: {
    ...DEFAULT_RULE,
    habit: 'multi-stem',
    leafKind: 'round',
    branches: 16,
    forks: 4,
    shoots: 5,
    start: 0.30,
    spread: 0.34,
    lift: 0.62,
    bend: 0.18,
    twist: 0.32,
    droop: 0.18,
    flare: 0.24,
    density: 1.02,
    leafSize: 0.034,
    leafWidth: 0.46,
    multiLeaderCount: 2,
    surfaceRootStrength: 0.24,
  },
  pine: {
    ...DEFAULT_RULE,
    habit: 'conifer-pine',
    leafKind: 'pine',
    evergreen: true,
    branches: 18,
    forks: 5,
    shoots: 5,
    start: 0.44,
    spread: 0.50,
    lift: 0.28,
    bend: 0.24,
    twist: 0.48,
    droop: 0.16,
    flare: 0.52,
    density: 1.15,
    leafSize: 0.056,
    leafWidth: 0.46,
    leafFold: 0.24,
    leafCup: 0.16,
    shootAspect: 0.96,
    shootScale: 1.25,
  },
  spruce: {
    ...DEFAULT_RULE,
    habit: 'conifer-cone',
    leafKind: 'needle',
    evergreen: true,
    branches: 28,
    forks: 4,
    shoots: 4,
    start: 0.12,
    spread: 0.33,
    lift: 0.10,
    bend: 0.08,
    twist: 0.22,
    droop: 0.34,
    flare: 0.38,
    density: 1.18,
    leafSize: 0.050,
    leafWidth: 0.42,
    leafFold: 0.28,
    leafCup: 0.14,
    shootAspect: 0.88,
    shootScale: 1.15,
  },
  cypress: {
    ...DEFAULT_RULE,
    habit: 'conifer-flame',
    leafKind: 'scale',
    evergreen: true,
    branches: 26,
    forks: 3,
    shoots: 4,
    start: 0.10,
    spread: 0.15,
    lift: 0.78,
    bend: 0.06,
    twist: 0.18,
    droop: 0.04,
    flare: 0.26,
    density: 1.25,
    leafSize: 0.048,
    leafWidth: 0.34,
    leafFold: 0.26,
    shootAspect: 0.82,
    shootScale: 1.10,
  },
  araucaria: {
    ...DEFAULT_RULE,
    habit: 'conifer-araucaria',
    leafKind: 'scale',
    evergreen: true,
    branches: 18,
    forks: 4,
    shoots: 4,
    start: 0.62,
    spread: 0.48,
    lift: 0.42,
    bend: 0.06,
    twist: 0.20,
    droop: 0.06,
    flare: 0.44,
    density: 1.22,
    leafSize: 0.052,
    leafWidth: 0.44,
    leafFold: 0.28,
    shootAspect: 0.94,
    shootScale: 1.20,
  },
  sequoia: {
    ...DEFAULT_RULE,
    habit: 'conifer-sequoia',
    leafKind: 'scale',
    evergreen: true,
    branches: 26,
    forks: 4,
    shoots: 4,
    start: 0.36,
    spread: 0.28,
    lift: 0.16,
    bend: 0.05,
    twist: 0.22,
    droop: 0.24,
    flare: 0.72,
    density: 1.20,
    leafSize: 0.046,
    leafWidth: 0.36,
    leafFold: 0.26,
    buttress: 0.55,
    surfaceRootStrength: 0.78,
    shootAspect: 0.86,
    shootScale: 1.12,
  },
  cedar: {
    ...DEFAULT_RULE,
    habit: 'conifer-tabular',
    leafKind: 'needle',
    evergreen: true,
    branches: 20,
    forks: 5,
    shoots: 5,
    start: 0.34,
    spread: 0.58,
    lift: 0.08,
    bend: 0.14,
    twist: 0.34,
    droop: 0.08,
    flare: 0.64,
    density: 1.18,
    leafSize: 0.048,
    leafWidth: 0.42,
    leafFold: 0.18,
    shootAspect: 0.92,
    shootScale: 1.14,
  },
  baobab: {
    ...DEFAULT_RULE,
    habit: 'baobab',
    leafKind: 'palmate',
    branches: 11,
    forks: 5,
    shoots: 5,
    start: 0.62,
    spread: 0.52,
    lift: 0.64,
    bend: 0.14,
    twist: 0.66,
    droop: 0.10,
    flare: 0.70,
    density: 0.95,
    leafSize: 0.044,
    leafWidth: 0.48,
    bottleBulge: 0.62,
    buttress: 0.30,
    surfaceRootStrength: 0.60,
  },
  banyan: {
    ...DEFAULT_RULE,
    habit: 'banyan',
    leafKind: 'ovate',
    evergreen: true,
    branches: 16,
    forks: 5,
    shoots: 6,
    start: 0.28,
    spread: 0.76,
    lift: 0.36,
    bend: 0.28,
    twist: 0.68,
    droop: 0.16,
    flare: 0.92,
    density: 1.28,
    leafSize: 0.042,
    leafWidth: 0.34,
    buttress: 0.68,
    surfaceRootStrength: 0.95,
  },
  eucalyptus: {
    ...DEFAULT_RULE,
    habit: 'eucalyptus',
    leafKind: 'lance',
    arrangement: 'alternate',
    evergreen: true,
    branches: 15,
    forks: 5,
    shoots: 6,
    start: 0.38,
    spread: 0.44,
    lift: 0.62,
    bend: 0.30,
    twist: 0.48,
    droop: 0.42,
    flare: 0.44,
    density: 1.06,
    leafSize: 0.046,
    leafWidth: 0.16,
    leafCurl: 0.24,
    redPetiole: true,
  },
  jatoba: {
    ...DEFAULT_RULE,
    habit: 'broadleaf',
    leafKind: 'ovate',
    evergreen: true,
    branches: 16,
    forks: 5,
    shoots: 6,
    start: 0.36,
    spread: 0.68,
    lift: 0.48,
    bend: 0.24,
    twist: 0.56,
    droop: 0.10,
    flare: 0.95,
    density: 1.24,
    leafSize: 0.040,
    leafWidth: 0.34,
    buttress: 0.76,
    surfaceRootStrength: 0.95,
  },
  olive: {
    ...DEFAULT_RULE,
    habit: 'olive',
    leafKind: 'lance',
    arrangement: 'opposite',
    evergreen: true,
    branches: 15,
    forks: 5,
    shoots: 6,
    start: 0.28,
    spread: 0.62,
    lift: 0.42,
    bend: 0.62,
    twist: 0.82,
    droop: 0.18,
    flare: 0.78,
    density: 1.24,
    leafSize: 0.036,
    leafWidth: 0.18,
    buttress: 0.48,
    surfaceRootStrength: 0.78,
  },
  mangrove: {
    ...DEFAULT_RULE,
    habit: 'mangrove',
    leafKind: 'ovate',
    arrangement: 'opposite',
    evergreen: true,
    branches: 15,
    forks: 5,
    shoots: 6,
    start: 0.36,
    spread: 0.64,
    lift: 0.44,
    bend: 0.38,
    twist: 0.56,
    droop: 0.14,
    flare: 0.48,
    density: 1.20,
    leafSize: 0.042,
    leafWidth: 0.32,
    surfaceRootStrength: 0.20,
    redPetiole: true,
  },
  apple: {
    ...DEFAULT_RULE,
    habit: 'broadleaf',
    leafKind: 'ovate',
    branches: 15,
    forks: 5,
    shoots: 6,
    start: 0.26,
    spread: 0.58,
    lift: 0.46,
    bend: 0.44,
    twist: 0.60,
    droop: 0.14,
    flare: 0.52,
    density: 1.24,
    leafSize: 0.042,
    leafWidth: 0.34,
  },
  orange: {
    ...DEFAULT_RULE,
    habit: 'broadleaf',
    leafKind: 'ellipse',
    evergreen: true,
    branches: 15,
    forks: 5,
    shoots: 6,
    start: 0.24,
    spread: 0.52,
    lift: 0.48,
    bend: 0.32,
    twist: 0.46,
    droop: 0.10,
    flare: 0.42,
    density: 1.28,
    leafSize: 0.042,
    leafWidth: 0.30,
  },
  lemon: {
    ...DEFAULT_RULE,
    habit: 'broadleaf',
    leafKind: 'ellipse',
    evergreen: true,
    branches: 14,
    forks: 5,
    shoots: 6,
    start: 0.24,
    spread: 0.52,
    lift: 0.46,
    bend: 0.38,
    twist: 0.52,
    droop: 0.12,
    flare: 0.40,
    density: 1.22,
    leafSize: 0.042,
    leafWidth: 0.30,
  },
  mango: {
    ...DEFAULT_RULE,
    habit: 'broadleaf',
    leafKind: 'lance',
    evergreen: true,
    branches: 16,
    forks: 5,
    shoots: 6,
    start: 0.26,
    spread: 0.62,
    lift: 0.46,
    bend: 0.34,
    twist: 0.48,
    droop: 0.24,
    flare: 0.62,
    density: 1.28,
    leafSize: 0.048,
    leafWidth: 0.20,
    leafCurl: 0.20,
  },
  jabuticaba: {
    ...DEFAULT_RULE,
    habit: 'broadleaf',
    leafKind: 'ovate',
    evergreen: true,
    branches: 15,
    forks: 5,
    shoots: 6,
    start: 0.22,
    spread: 0.56,
    lift: 0.48,
    bend: 0.46,
    twist: 0.58,
    droop: 0.14,
    flare: 0.52,
    density: 1.26,
    leafSize: 0.032,
    leafWidth: 0.28,
  },
  peach: {
    ...DEFAULT_RULE,
    habit: 'broadleaf',
    leafKind: 'lance',
    branches: 14,
    forks: 5,
    shoots: 6,
    start: 0.26,
    spread: 0.56,
    lift: 0.48,
    bend: 0.42,
    twist: 0.54,
    droop: 0.18,
    flare: 0.48,
    density: 1.18,
    leafSize: 0.044,
    leafWidth: 0.22,
  },
  // Specialized generators handle palm, coconut, bonsai, dragon-tree; kept here for exhaustive type safety.
  palm: DEFAULT_RULE,
  coconut: DEFAULT_RULE,
  bonsai: DEFAULT_RULE,
  'dragon-tree': DEFAULT_RULE,
};

const ORNAMENTAL_OVERRIDES: Readonly<Record<OrnamentalPreset, Partial<ProcThreeTreeSpeciesRule>>> = {
  'ipe-yellow': {
    leafKind: 'palmate',
    branches: 15,
    forks: 5,
    shoots: 6,
    spread: 0.60,
    lift: 0.54,
    bend: 0.48,
    twist: 0.64,
    leafSize: 0.044,
    leafWidth: 0.46,
  },
  'ipe-pink': {
    leafKind: 'palmate',
    branches: 15,
    forks: 5,
    shoots: 6,
    spread: 0.60,
    lift: 0.54,
    bend: 0.48,
    twist: 0.64,
    leafSize: 0.044,
    leafWidth: 0.46,
  },
  'ipe-purple': {
    leafKind: 'palmate',
    branches: 15,
    forks: 5,
    shoots: 6,
    spread: 0.62,
    lift: 0.52,
    bend: 0.50,
    twist: 0.64,
    leafSize: 0.044,
    leafWidth: 0.46,
  },
  'ipe-white': {
    leafKind: 'palmate',
    branches: 14,
    forks: 5,
    shoots: 6,
    spread: 0.56,
    lift: 0.56,
    bend: 0.44,
    twist: 0.58,
    leafSize: 0.042,
    leafWidth: 0.46,
  },
  jacaranda: {
    leafKind: 'bipinnate',
    branches: 15,
    forks: 5,
    shoots: 6,
    spread: 0.64,
    lift: 0.52,
    bend: 0.42,
    twist: 0.56,
    leafSize: 0.054,
    leafWidth: 0.44,
  },
  flamboyant: {
    leafKind: 'bipinnate',
    branches: 16,
    forks: 5,
    shoots: 6,
    start: 0.30,
    spread: 0.76,
    lift: 0.34,
    bend: 0.38,
    twist: 0.54,
    leafSize: 0.056,
    leafWidth: 0.44,
    buttress: 0.52,
  },
  cherry: {
    leafKind: 'ovate',
    branches: 15,
    forks: 5,
    shoots: 6,
    spread: 0.62,
    lift: 0.48,
    bend: 0.46,
    twist: 0.58,
    leafSize: 0.042,
    leafWidth: 0.32,
  },
  quaresmeira: {
    leafKind: 'ovate',
    evergreen: true,
    branches: 14,
    forks: 5,
    shoots: 6,
    spread: 0.54,
    lift: 0.54,
    bend: 0.40,
    twist: 0.52,
    leafSize: 0.042,
    leafWidth: 0.32,
  },
  manaca: {
    leafKind: 'ovate',
    evergreen: true,
    branches: 14,
    forks: 5,
    shoots: 6,
    spread: 0.54,
    lift: 0.50,
    bend: 0.42,
    twist: 0.52,
    leafSize: 0.040,
    leafWidth: 0.32,
  },
  magnolia: {
    leafKind: 'ellipse',
    evergreen: true,
    branches: 15,
    forks: 5,
    shoots: 6,
    spread: 0.56,
    lift: 0.50,
    bend: 0.36,
    twist: 0.46,
    leafSize: 0.048,
    leafWidth: 0.34,
  },
  paineira: {
    leafKind: 'palmate',
    habit: 'baobab',
    branches: 14,
    forks: 5,
    shoots: 6,
    start: 0.44,
    spread: 0.66,
    lift: 0.44,
    bend: 0.24,
    twist: 0.52,
    leafSize: 0.046,
    leafWidth: 0.48,
    bottleBulge: 0.58,
    buttress: 0.48,
  },
  acacia: {
    leafKind: 'bipinnate',
    branches: 15,
    forks: 5,
    shoots: 6,
    start: 0.36,
    spread: 0.74,
    lift: 0.34,
    bend: 0.36,
    twist: 0.52,
    leafSize: 0.052,
    leafWidth: 0.42,
  },
};

export function resolveProcThreeTreeRule(
  species: TreeSpecies,
  ornamental?: OrnamentalPreset,
): ProcThreeTreeSpeciesRule {
  const base = SPECIES_RULES[species] ?? DEFAULT_RULE;
  if (!ornamental) return base;
  return { ...base, ...ORNAMENTAL_OVERRIDES[ornamental] };
}

export function resolveProcThreeTreeConfig(recipe: TreeRecipe): ResolvedProcThreeTreeConfig {
  const parameters = recipe.parameters;
  const rule = resolveProcThreeTreeRule(parameters.species, parameters.ornamental);
  const options = { ...vegetationDefaults, ...parameters };
  const wood = { ...woodDefaultsV7, ...parameters };
  const fusion = { ...fusionDefaultsV8, ...parameters };
  const crown = { ...crownDefaultsV9, ...parameters };
  const condition: EnvironmentalCondition = parameters.condition ?? 'none';
  const lod = recipe.lod;
  const budgetProfile: TreeBudgetProfile = parameters.budgetProfile ?? 'studio';
  const isConifer = isConiferSpecies(parameters.species);

  const ageHeightScale = parameters.age === 'young' ? 0.72 : parameters.age === 'old' ? 1.12 : 1;
  const ageRadiusScale = parameters.age === 'young' ? 0.68 : parameters.age === 'old' ? 1.20 : 1;
  const height = parameters.height * ageHeightScale;
  const radius = parameters.trunkRadius * ageRadiusScale;

  const shape = options.crownShape;
  const shapeSpread =
    shape === 'columnar' ? 0.64 : shape === 'spreading' ? 1.24 : shape === 'open' ? 1.08 : shape === 'rounded' ? 1.02 : 1;
  const shapeLift =
    shape === 'columnar' ? 1.28 : shape === 'spreading' ? 0.76 : shape === 'open' ? 1.04 : 1;

  // Budget + LOD scaling guarantees LOD0 > LOD1 > LOD2 and mobile < studio triangles.
  const lodBranchScale = lod === 0 ? 1 : lod === 1 ? 0.74 : 0.52;
  const lodForkScale = lod === 0 ? 1 : lod === 1 ? 0.76 : 0.58;
  const lodShootScale = lod === 0 ? 1 : lod === 1 ? 0.68 : 0.46;
  const budgetScale = budgetProfile === 'mobile' ? 0.62 : budgetProfile === 'game' ? 0.80 : 1;

  const crownFill = clamp(crown.crownFill, 0, 1);
  const crownLobes = clamp(Math.round(crown.crownLobes), 2, 9);
  const crownDepth = clamp(crown.crownDepth, 0.55, 1.5);
  const crownGap = clamp(crown.crownGap, 0, 1);
  const branchVariation = clamp(wood.branchVariation, 0, 1);
  const rootLength = clamp(fusion.rootLength, 1, 6);
  const junctionBlend = clamp(fusion.junctionBlend, 0, 1);
  const woodResolution = clamp(fusion.woodResolution, 48, 112);

  // Neutral multiplier (= 1.0 at default crownFill = 0.65) so default budgets remain stable while slider has clear range.
  const fillShootScale = 0.74 + 0.40 * crownFill;
  const densityFactor = 0.68 + 0.42 * parameters.density;
  const branches = Math.max(5, Math.round(rule.branches * densityFactor * lodBranchScale * budgetScale));
  const forks = Math.max(2, Math.round(rule.forks * lodForkScale * (budgetProfile === 'mobile' ? 0.78 : 1)));
  const shoots = Math.max(2, Math.round(rule.shoots * fillShootScale * lodShootScale * (budgetProfile === 'mobile' ? 0.75 : 1)));

  const start = clamp(
    (parameters.branchStart !== undefined ? (parameters.branchStart * 0.68 + rule.start * 0.32) : rule.start)
      + (1 - crownDepth) * 0.14,
    0.08,
    0.72,
  );
  const spread = clamp(rule.spread * parameters.crownWidth * options.branchSpread * shapeSpread, 0.12, 1.15);
  const lift = clamp(rule.lift * shapeLift * (0.72 + 0.28 * crownDepth), 0.05, 0.96);
  const bend = clamp(rule.bend * (0.45 + 1.45 * parameters.curvature), 0.04, 1.15);
  const twist = clamp(rule.twist * (0.55 + 0.95 * wood.woodTwist), 0.12, 1.15);

  // Ornamental trees drop most foliage at peak bloom (especially Ipês), whereas deciduous trees are bare in winter.
  const stage = parameters.bloomStage ?? (parameters.ornamental ? 'bloom' : 'foliage');
  const isDeciduousWinter = parameters.season === 'winter' && !rule.evergreen;
  const leafDensityRaw = options.leafDensity * (parameters.health === 'dry' ? 0.62 : 1);
  const ornamentalLeafFactor =
    parameters.ornamental && (stage === 'bloom' || stage === 'buds')
      ? parameters.ornamental.startsWith('ipe-')
        ? 0.22
        : parameters.ornamental === 'cherry' || parameters.ornamental === 'magnolia'
          ? 0.32
          : 0.62
      : 1;
  const hasFoliage =
    parameters.health !== 'dead'
    && condition !== 'dead'
    && condition !== 'charred'
    && stage !== 'bare'
    && !isDeciduousWinter
    && leafDensityRaw > 0.01;

  // Compensate leaf blade area slightly on coarse LODs so silhouette volume stays consistent.
  const lodLeafCompensation = lod === 2 ? 1.24 : lod === 1 ? 1.10 : 1;
  const leafSize = height * rule.leafSize * options.leafScale * lodLeafCompensation;
  const fillLeafFactor = 0.68 + 0.49 * crownFill;
  const gapLeafFactor = 1.14 - 0.46 * crownGap;
  const leafDensity =
    rule.density
    * leafDensityRaw
    * ornamentalLeafFactor
    * fillLeafFactor
    * gapLeafFactor
    * (budgetProfile === 'mobile' ? 0.66 : budgetProfile === 'game' ? 0.84 : 1);

  return {
    rule,
    species: parameters.species,
    ornamental: parameters.ornamental,
    height,
    radius,
    branches,
    forks,
    shoots,
    start,
    spread,
    lift,
    bend,
    twist,
    droop: rule.droop,
    flare: clamp(rule.flare * (0.55 + 0.70 * wood.rootFlare), 0.12, 1.35),
    asymmetry: options.asymmetry,
    leafDensity,
    leafSize,
    leafWidth: rule.leafWidth,
    leafFold: rule.leafFold,
    leafCup: rule.leafCup,
    leafCurl: rule.leafCurl,
    leafTwist: rule.leafTwist,
    rootExposure: parameters.rootExposure,
    rootCount: wood.rootCount,
    rootLength,
    junctionBlend,
    woodResolution,
    branchVariation,
    crownFill,
    crownLobes,
    crownDepth,
    crownGap,
    condition,
    barkScale: wood.barkScale,
    weathering: parameters.barkWeathering ?? 0.45,
    moss: options.moss,
    lod,
    budgetProfile,
    leafRows: lod === 0 && budgetProfile === 'studio' ? 3 : 2,
    hasFoliage,
    isConifer,
    emitPetioles: lod === 0 && budgetProfile !== 'mobile' && !isConifer,
  };
}
