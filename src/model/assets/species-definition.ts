/**
 * Declarative, versioned, serializable Botanical Species Definition System.
 * Pure model module: zero DOM and zero Three.js dependencies.
 */

export const SPECIES_DEFINITION_SCHEMA_VERSION = 1 as const;

export const GROWTH_ARCHITECTURES = [
  'space-colonization',
  'lsystem',
  'hierarchical-tiers',
  'rosette',
  'climbing-vine',
] as const;
export type GrowthArchitecture = (typeof GROWTH_ARCHITECTURES)[number];

export const PRODUCTION_PROFILES = ['game', 'archviz'] as const;
export type ProductionProfileId = (typeof PRODUCTION_PROFILES)[number];

export const MATERIAL_QUALITY_PRESETS = ['low-cost', 'balanced', 'high-quality', 'archviz'] as const;
export type MaterialQualityPresetId = (typeof MATERIAL_QUALITY_PRESETS)[number];

export const PHYLLOTAXIS_PATTERNS = [
  'fibonacci-spiral',
  'helical',
  'radial',
  'whorled',
  'decussate',
  'opposite',
  'alternate',
  'distichous',
] as const;
export type PhyllotaxisPattern = (typeof PHYLLOTAXIS_PATTERNS)[number];

export const CROWN_ENVELOPE_SHAPES = [
  'ellipsoid',
  'dome',
  'columnar',
  'conical',
  'weeping',
  'irregular-lobed',
  'shrub-mound',
  'wall-arch',
  'root-spread',
] as const;
export type CrownEnvelopeShape = (typeof CROWN_ENVELOPE_SHAPES)[number];

export const COMPOUND_LEAF_PATTERNS = [
  'simple',
  'pinnate',
  'bipinnate',
  'palmate',
  'trifoliate',
] as const;
export type CompoundLeafPattern = (typeof COMPOUND_LEAF_PATTERNS)[number];

export const FLOWER_SYMMETRY_TYPES = [
  'radial',
  'bilateral',
  'tubular',
  'composite',
  'multi-whorl',
] as const;
export type FlowerSymmetryType = (typeof FLOWER_SYMMETRY_TYPES)[number];

export const INFLORESCENCE_TYPES = [
  'solitary',
  'raceme',
  'panicle',
  'umbel',
  'spike',
  'capitulum',
  'cluster',
] as const;
export type InflorescenceType = (typeof INFLORESCENCE_TYPES)[number];

export interface SpeciesBranchingProfile {
  readonly architecture: GrowthArchitecture;
  readonly crownEnvelope: CrownEnvelopeShape;
  readonly apicalDominance: number;
  readonly maxOrder: number;
  readonly branchAngleDeg: number;
  readonly pipeModelExponent: number;
  readonly gravitropism: number;
  readonly phototropism: number;
  readonly trunkHeightMeters: number;
  readonly trunkBaseRadiusMeters: number;
  readonly crownRadiusMeters: number;
  readonly lsystemPreset?: 'fern' | 'cactus' | 'vine' | 'shrub' | 'modular-branch';
}

export interface SpeciesLeafProfile {
  readonly enabled: boolean;
  readonly compound: CompoundLeafPattern;
  readonly shape: 'ovate' | 'lanceolate' | 'cordate' | 'linear' | 'elliptic' | 'lobed' | 'serrated' | 'undulate' | 'asymmetric';
  readonly margin: 'entire' | 'serrate' | 'double' | 'scalloped' | 'spiny' | 'wavy';
  readonly lengthMeters: number;
  readonly widthMeters: number;
  readonly longitudinalCurve: number;
  readonly transverseCup: number;
  readonly marginUndulation: number;
  readonly veinRelief: number;
  readonly thicknessMeters: number;
  readonly leafletCount?: number;
  readonly phyllotaxis: PhyllotaxisPattern;
  readonly primaryColorHex: string;
  readonly secondaryColorHex: string;
}

export interface SpeciesFlowerProfile {
  readonly enabled: boolean;
  readonly symmetry: FlowerSymmetryType;
  readonly inflorescence: InflorescenceType;
  readonly petalCount: number;
  readonly whorls: number;
  readonly petalLengthMeters: number;
  readonly petalWidthMeters: number;
  readonly sepalCount: number;
  readonly stamenCount: number;
  readonly petalColorHex: string;
  readonly centerColorHex: string;
  readonly floralCount: number;
}

export interface SpeciesMaterialProfile {
  readonly barkFamily: 'fissured-oak' | 'plated-pine' | 'papery-birch' | 'smooth-green' | 'ribbed-cactus' | 'woody-vine';
  readonly barkColorHex: string;
  readonly barkRoughness: number;
  readonly leafRoughness: number;
  readonly leafTranslucency: number;
  readonly petalSheen: number;
  readonly mossAmount: number;
  readonly lichenAmount: number;
}

export interface SpeciesMaturityCurve {
  readonly minAgeYears: number;
  readonly adultAgeYears: number;
  readonly maxAgeYears: number;
  readonly heightScaleRange: readonly [number, number];
  readonly girthScaleRange: readonly [number, number];
  readonly densityScaleRange: readonly [number, number];
}

export interface SpeciesDefinition {
  readonly schemaVersion: typeof SPECIES_DEFINITION_SCHEMA_VERSION;
  readonly id: string;
  readonly commonName: string;
  readonly scientificName: string;
  readonly category: 'tree' | 'shrub' | 'fern' | 'flower' | 'succulent' | 'vine';
  readonly legacySpeciesHint?: string;
  readonly branching: SpeciesBranchingProfile;
  readonly leaf: SpeciesLeafProfile;
  readonly flower: SpeciesFlowerProfile;
  readonly materials: SpeciesMaterialProfile;
  readonly maturity: SpeciesMaturityCurve;
  readonly randomization: {
    readonly angleJitterDeg: number;
    readonly scaleJitter: number;
    readonly curvatureJitter: number;
  };
}

function isFiniteInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validates an external JSON payload into a strict `SpeciesDefinition`. */
export function parseSpeciesDefinition(input: unknown): SpeciesDefinition {
  if (!isRecord(input)) {
    throw new Error('SpeciesDefinition deve ser um objeto JSON.');
  }
  if (input.schemaVersion !== SPECIES_DEFINITION_SCHEMA_VERSION) {
    throw new Error(`SpeciesDefinition.schemaVersion inválido: esperado ${SPECIES_DEFINITION_SCHEMA_VERSION}.`);
  }
  if (typeof input.id !== 'string' || !input.id.trim()) {
    throw new Error('SpeciesDefinition.id obrigatório.');
  }
  if (typeof input.commonName !== 'string' || !input.commonName.trim()) {
    throw new Error('SpeciesDefinition.commonName obrigatório.');
  }
  if (!isRecord(input.branching) || !isRecord(input.leaf) || !isRecord(input.flower) || !isRecord(input.materials)) {
    throw new Error('SpeciesDefinition exige seções branching, leaf, flower e materials.');
  }
  if (!(GROWTH_ARCHITECTURES as readonly string[]).includes(String(input.branching.architecture))) {
    throw new Error(`Arquitetura de crescimento inválida: ${String(input.branching.architecture)}`);
  }
  if (!(CROWN_ENVELOPE_SHAPES as readonly string[]).includes(String(input.branching.crownEnvelope))) {
    throw new Error(`Envelope de copa inválido: ${String(input.branching.crownEnvelope)}`);
  }
  if (!isFiniteInRange(input.branching.trunkHeightMeters, 0.05, 80)) {
    throw new Error('trunkHeightMeters fora do intervalo válido [0.05, 80].');
  }
  if (!isFiniteInRange(input.branching.trunkBaseRadiusMeters, 0.002, 5)) {
    throw new Error('trunkBaseRadiusMeters fora do intervalo válido [0.002, 5].');
  }
  if (!(PHYLLOTAXIS_PATTERNS as readonly string[]).includes(String(input.leaf.phyllotaxis))) {
    throw new Error(`Padrão de filotaxia inválido: ${String(input.leaf.phyllotaxis)}`);
  }
  return input as unknown as SpeciesDefinition;
}

/** Curated catalog of 12 benchmark botanical species covering trees, shrubs, ferns, flowers, succulents, and vines. */
export const CURATED_SPECIES_DEFINITIONS: readonly SpeciesDefinition[] = [
  {
    schemaVersion: 1,
    id: 'oak-colonized',
    commonName: 'Carvalho Europeu',
    scientificName: 'Quercus robur',
    category: 'tree',
    legacySpeciesHint: 'oak',
    branching: {
      architecture: 'space-colonization',
      crownEnvelope: 'dome',
      apicalDominance: 0.42,
      maxOrder: 4,
      branchAngleDeg: 44,
      pipeModelExponent: 2.35,
      gravitropism: 0.14,
      phototropism: 0.35,
      trunkHeightMeters: 7.2,
      trunkBaseRadiusMeters: 0.36,
      crownRadiusMeters: 3.4,
    },
    leaf: {
      enabled: true,
      compound: 'simple',
      shape: 'lobed',
      margin: 'wavy',
      lengthMeters: 0.14,
      widthMeters: 0.085,
      longitudinalCurve: 0.22,
      transverseCup: 0.16,
      marginUndulation: 0.18,
      veinRelief: 0.65,
      thicknessMeters: 0.0018,
      phyllotaxis: 'helical',
      primaryColorHex: '#3f6e2c',
      secondaryColorHex: '#6a963f',
    },
    flower: {
      enabled: false,
      symmetry: 'radial',
      inflorescence: 'solitary',
      petalCount: 0,
      whorls: 0,
      petalLengthMeters: 0,
      petalWidthMeters: 0,
      sepalCount: 0,
      stamenCount: 0,
      petalColorHex: '#d4c868',
      centerColorHex: '#8d7a32',
      floralCount: 0,
    },
    materials: {
      barkFamily: 'fissured-oak',
      barkColorHex: '#59473a',
      barkRoughness: 0.88,
      leafRoughness: 0.56,
      leafTranslucency: 0.38,
      petalSheen: 0.15,
      mossAmount: 0.24,
      lichenAmount: 0.16,
    },
    maturity: {
      minAgeYears: 1,
      adultAgeYears: 45,
      maxAgeYears: 150,
      heightScaleRange: [0.35, 1.35],
      girthScaleRange: [0.3, 1.8],
      densityScaleRange: [0.5, 1.15],
    },
    randomization: { angleJitterDeg: 14, scaleJitter: 0.18, curvatureJitter: 0.22 },
  },
  {
    schemaVersion: 1,
    id: 'pine-conifer',
    commonName: 'Pinheiro Silvestre',
    scientificName: 'Pinus sylvestris',
    category: 'tree',
    legacySpeciesHint: 'pine',
    branching: {
      architecture: 'space-colonization',
      crownEnvelope: 'conical',
      apicalDominance: 0.88,
      maxOrder: 3,
      branchAngleDeg: 68,
      pipeModelExponent: 2.1,
      gravitropism: -0.08,
      phototropism: 0.25,
      trunkHeightMeters: 9.4,
      trunkBaseRadiusMeters: 0.28,
      crownRadiusMeters: 2.4,
    },
    leaf: {
      enabled: true,
      compound: 'simple',
      shape: 'linear',
      margin: 'entire',
      lengthMeters: 0.09,
      widthMeters: 0.008,
      longitudinalCurve: 0.08,
      transverseCup: 0.04,
      marginUndulation: 0.02,
      veinRelief: 0.2,
      thicknessMeters: 0.0012,
      phyllotaxis: 'whorled',
      primaryColorHex: '#254a32',
      secondaryColorHex: '#3b6a48',
    },
    flower: {
      enabled: false,
      symmetry: 'radial',
      inflorescence: 'solitary',
      petalCount: 0,
      whorls: 0,
      petalLengthMeters: 0,
      petalWidthMeters: 0,
      sepalCount: 0,
      stamenCount: 0,
      petalColorHex: '#7d5a3b',
      centerColorHex: '#5a3d24',
      floralCount: 0,
    },
    materials: {
      barkFamily: 'plated-pine',
      barkColorHex: '#6c4936',
      barkRoughness: 0.84,
      leafRoughness: 0.62,
      leafTranslucency: 0.22,
      petalSheen: 0.1,
      mossAmount: 0.12,
      lichenAmount: 0.18,
    },
    maturity: {
      minAgeYears: 1,
      adultAgeYears: 40,
      maxAgeYears: 120,
      heightScaleRange: [0.3, 1.4],
      girthScaleRange: [0.28, 1.5],
      densityScaleRange: [0.55, 1.1],
    },
    randomization: { angleJitterDeg: 10, scaleJitter: 0.15, curvatureJitter: 0.15 },
  },
  {
    schemaVersion: 1,
    id: 'willow-weeping',
    commonName: 'Salgueiro-Chorão',
    scientificName: 'Salix babylonica',
    category: 'tree',
    legacySpeciesHint: 'willow',
    branching: {
      architecture: 'space-colonization',
      crownEnvelope: 'weeping',
      apicalDominance: 0.35,
      maxOrder: 4,
      branchAngleDeg: 52,
      pipeModelExponent: 2.25,
      gravitropism: -0.58,
      phototropism: 0.18,
      trunkHeightMeters: 6.8,
      trunkBaseRadiusMeters: 0.34,
      crownRadiusMeters: 3.6,
    },
    leaf: {
      enabled: true,
      compound: 'simple',
      shape: 'lanceolate',
      margin: 'serrate',
      lengthMeters: 0.15,
      widthMeters: 0.022,
      longitudinalCurve: 0.38,
      transverseCup: 0.08,
      marginUndulation: 0.06,
      veinRelief: 0.42,
      thicknessMeters: 0.0011,
      phyllotaxis: 'alternate',
      primaryColorHex: '#5a8a3e',
      secondaryColorHex: '#84b252',
    },
    flower: {
      enabled: false,
      symmetry: 'radial',
      inflorescence: 'spike',
      petalCount: 0,
      whorls: 0,
      petalLengthMeters: 0,
      petalWidthMeters: 0,
      sepalCount: 0,
      stamenCount: 0,
      petalColorHex: '#cbd270',
      centerColorHex: '#8a9238',
      floralCount: 0,
    },
    materials: {
      barkFamily: 'fissured-oak',
      barkColorHex: '#635646',
      barkRoughness: 0.86,
      leafRoughness: 0.5,
      leafTranslucency: 0.48,
      petalSheen: 0.12,
      mossAmount: 0.28,
      lichenAmount: 0.12,
    },
    maturity: {
      minAgeYears: 1,
      adultAgeYears: 30,
      maxAgeYears: 90,
      heightScaleRange: [0.38, 1.3],
      girthScaleRange: [0.32, 1.6],
      densityScaleRange: [0.6, 1.15],
    },
    randomization: { angleJitterDeg: 18, scaleJitter: 0.2, curvatureJitter: 0.3 },
  },
  {
    schemaVersion: 1,
    id: 'birch-silver',
    commonName: 'Bétula Prateada',
    scientificName: 'Betula pendula',
    category: 'tree',
    legacySpeciesHint: 'birch',
    branching: {
      architecture: 'space-colonization',
      crownEnvelope: 'columnar',
      apicalDominance: 0.72,
      maxOrder: 4,
      branchAngleDeg: 38,
      pipeModelExponent: 2.15,
      gravitropism: -0.12,
      phototropism: 0.42,
      trunkHeightMeters: 7.8,
      trunkBaseRadiusMeters: 0.19,
      crownRadiusMeters: 2.1,
    },
    leaf: {
      enabled: true,
      compound: 'simple',
      shape: 'ovate',
      margin: 'double',
      lengthMeters: 0.075,
      widthMeters: 0.056,
      longitudinalCurve: 0.16,
      transverseCup: 0.12,
      marginUndulation: 0.1,
      veinRelief: 0.58,
      thicknessMeters: 0.0012,
      phyllotaxis: 'alternate',
      primaryColorHex: '#568d3a',
      secondaryColorHex: '#8dc24e',
    },
    flower: {
      enabled: false,
      symmetry: 'radial',
      inflorescence: 'solitary',
      petalCount: 0,
      whorls: 0,
      petalLengthMeters: 0,
      petalWidthMeters: 0,
      sepalCount: 0,
      stamenCount: 0,
      petalColorHex: '#d5c774',
      centerColorHex: '#94863c',
      floralCount: 0,
    },
    materials: {
      barkFamily: 'papery-birch',
      barkColorHex: '#dfd9cf',
      barkRoughness: 0.64,
      leafRoughness: 0.46,
      leafTranslucency: 0.52,
      petalSheen: 0.15,
      mossAmount: 0.08,
      lichenAmount: 0.22,
    },
    maturity: {
      minAgeYears: 1,
      adultAgeYears: 30,
      maxAgeYears: 85,
      heightScaleRange: [0.35, 1.3],
      girthScaleRange: [0.3, 1.45],
      densityScaleRange: [0.5, 1.1],
    },
    randomization: { angleJitterDeg: 14, scaleJitter: 0.18, curvatureJitter: 0.24 },
  },
  {
    schemaVersion: 1,
    id: 'shrub-garden',
    commonName: 'Arbusto Ornamental',
    scientificName: 'Rhododendron indicum',
    category: 'shrub',
    legacySpeciesHint: 'azalea',
    branching: {
      architecture: 'lsystem',
      crownEnvelope: 'shrub-mound',
      apicalDominance: 0.28,
      maxOrder: 4,
      branchAngleDeg: 42,
      pipeModelExponent: 2.0,
      gravitropism: 0.18,
      phototropism: 0.45,
      trunkHeightMeters: 1.35,
      trunkBaseRadiusMeters: 0.045,
      crownRadiusMeters: 0.95,
      lsystemPreset: 'shrub',
    },
    leaf: {
      enabled: true,
      compound: 'simple',
      shape: 'elliptic',
      margin: 'entire',
      lengthMeters: 0.065,
      widthMeters: 0.032,
      longitudinalCurve: 0.18,
      transverseCup: 0.14,
      marginUndulation: 0.06,
      veinRelief: 0.48,
      thicknessMeters: 0.0014,
      phyllotaxis: 'decussate',
      primaryColorHex: '#35662a',
      secondaryColorHex: '#578d3c',
    },
    flower: {
      enabled: true,
      symmetry: 'radial',
      inflorescence: 'cluster',
      petalCount: 5,
      whorls: 1,
      petalLengthMeters: 0.036,
      petalWidthMeters: 0.024,
      sepalCount: 5,
      stamenCount: 8,
      petalColorHex: '#e85b8e',
      centerColorHex: '#f6d156',
      floralCount: 16,
    },
    materials: {
      barkFamily: 'woody-vine',
      barkColorHex: '#634f3d',
      barkRoughness: 0.82,
      leafRoughness: 0.42,
      leafTranslucency: 0.42,
      petalSheen: 0.35,
      mossAmount: 0.1,
      lichenAmount: 0.05,
    },
    maturity: {
      minAgeYears: 1,
      adultAgeYears: 8,
      maxAgeYears: 25,
      heightScaleRange: [0.45, 1.35],
      girthScaleRange: [0.4, 1.4],
      densityScaleRange: [0.6, 1.2],
    },
    randomization: { angleJitterDeg: 16, scaleJitter: 0.22, curvatureJitter: 0.2 },
  },
  {
    schemaVersion: 1,
    id: 'fern-sword',
    commonName: 'Samambaia-Espada',
    scientificName: 'Nephrolepis exaltata',
    category: 'fern',
    legacySpeciesHint: 'fern',
    branching: {
      architecture: 'lsystem',
      crownEnvelope: 'dome',
      apicalDominance: 0.78,
      maxOrder: 3,
      branchAngleDeg: 58,
      pipeModelExponent: 1.85,
      gravitropism: -0.26,
      phototropism: 0.32,
      trunkHeightMeters: 0.72,
      trunkBaseRadiusMeters: 0.012,
      crownRadiusMeters: 0.68,
      lsystemPreset: 'fern',
    },
    leaf: {
      enabled: true,
      compound: 'pinnate',
      shape: 'lanceolate',
      margin: 'serrate',
      lengthMeters: 0.56,
      widthMeters: 0.12,
      longitudinalCurve: 0.52,
      transverseCup: 0.08,
      marginUndulation: 0.12,
      veinRelief: 0.52,
      thicknessMeters: 0.001,
      leafletCount: 18,
      phyllotaxis: 'fibonacci-spiral',
      primaryColorHex: '#3c7a2e',
      secondaryColorHex: '#71ae44',
    },
    flower: {
      enabled: false,
      symmetry: 'radial',
      inflorescence: 'solitary',
      petalCount: 0,
      whorls: 0,
      petalLengthMeters: 0,
      petalWidthMeters: 0,
      sepalCount: 0,
      stamenCount: 0,
      petalColorHex: '#639b38',
      centerColorHex: '#3f6e25',
      floralCount: 0,
    },
    materials: {
      barkFamily: 'smooth-green',
      barkColorHex: '#3c5b28',
      barkRoughness: 0.62,
      leafRoughness: 0.44,
      leafTranslucency: 0.56,
      petalSheen: 0.12,
      mossAmount: 0.14,
      lichenAmount: 0,
    },
    maturity: {
      minAgeYears: 1,
      adultAgeYears: 4,
      maxAgeYears: 15,
      heightScaleRange: [0.4, 1.3],
      girthScaleRange: [0.5, 1.2],
      densityScaleRange: [0.5, 1.25],
    },
    randomization: { angleJitterDeg: 12, scaleJitter: 0.16, curvatureJitter: 0.25 },
  },
  {
    schemaVersion: 1,
    id: 'rose-garden',
    commonName: 'Rosa Clássica',
    scientificName: 'Rosa hybrida',
    category: 'flower',
    legacySpeciesHint: 'rose',
    branching: {
      architecture: 'hierarchical-tiers',
      crownEnvelope: 'dome',
      apicalDominance: 0.65,
      maxOrder: 2,
      branchAngleDeg: 35,
      pipeModelExponent: 2.0,
      gravitropism: 0.25,
      phototropism: 0.5,
      trunkHeightMeters: 0.62,
      trunkBaseRadiusMeters: 0.007,
      crownRadiusMeters: 0.28,
    },
    leaf: {
      enabled: true,
      compound: 'pinnate',
      shape: 'ovate',
      margin: 'serrate',
      lengthMeters: 0.11,
      widthMeters: 0.068,
      longitudinalCurve: 0.18,
      transverseCup: 0.12,
      marginUndulation: 0.08,
      veinRelief: 0.62,
      thicknessMeters: 0.0012,
      leafletCount: 5,
      phyllotaxis: 'alternate',
      primaryColorHex: '#2f6127',
      secondaryColorHex: '#4f8638',
    },
    flower: {
      enabled: true,
      symmetry: 'multi-whorl',
      inflorescence: 'solitary',
      petalCount: 28,
      whorls: 4,
      petalLengthMeters: 0.052,
      petalWidthMeters: 0.044,
      sepalCount: 5,
      stamenCount: 16,
      petalColorHex: '#c81d45',
      centerColorHex: '#e6aa2c',
      floralCount: 1,
    },
    materials: {
      barkFamily: 'smooth-green',
      barkColorHex: '#436930',
      barkRoughness: 0.54,
      leafRoughness: 0.34,
      leafTranslucency: 0.38,
      petalSheen: 0.62,
      mossAmount: 0,
      lichenAmount: 0,
    },
    maturity: {
      minAgeYears: 1,
      adultAgeYears: 2,
      maxAgeYears: 10,
      heightScaleRange: [0.6, 1.25],
      girthScaleRange: [0.7, 1.2],
      densityScaleRange: [0.7, 1.15],
    },
    randomization: { angleJitterDeg: 9, scaleJitter: 0.12, curvatureJitter: 0.14 },
  },
  {
    schemaVersion: 1,
    id: 'orchid-phalaenopsis',
    commonName: 'Orquídea Phalaenopsis',
    scientificName: 'Phalaenopsis amabilis',
    category: 'flower',
    legacySpeciesHint: 'orchid',
    branching: {
      architecture: 'rosette',
      crownEnvelope: 'dome',
      apicalDominance: 0.85,
      maxOrder: 2,
      branchAngleDeg: 32,
      pipeModelExponent: 1.9,
      gravitropism: -0.18,
      phototropism: 0.52,
      trunkHeightMeters: 0.58,
      trunkBaseRadiusMeters: 0.005,
      crownRadiusMeters: 0.24,
    },
    leaf: {
      enabled: true,
      compound: 'simple',
      shape: 'elliptic',
      margin: 'entire',
      lengthMeters: 0.2,
      widthMeters: 0.075,
      longitudinalCurve: 0.28,
      transverseCup: 0.22,
      marginUndulation: 0.04,
      veinRelief: 0.28,
      thicknessMeters: 0.003,
      phyllotaxis: 'distichous',
      primaryColorHex: '#2e5d2a',
      secondaryColorHex: '#497d3b',
    },
    flower: {
      enabled: true,
      symmetry: 'bilateral',
      inflorescence: 'raceme',
      petalCount: 5,
      whorls: 2,
      petalLengthMeters: 0.048,
      petalWidthMeters: 0.038,
      sepalCount: 3,
      stamenCount: 2,
      petalColorHex: '#f4eaf7',
      centerColorHex: '#c8347c',
      floralCount: 7,
    },
    materials: {
      barkFamily: 'smooth-green',
      barkColorHex: '#426b34',
      barkRoughness: 0.42,
      leafRoughness: 0.28,
      leafTranslucency: 0.34,
      petalSheen: 0.58,
      mossAmount: 0,
      lichenAmount: 0,
    },
    maturity: {
      minAgeYears: 1,
      adultAgeYears: 3,
      maxAgeYears: 8,
      heightScaleRange: [0.65, 1.2],
      girthScaleRange: [0.75, 1.15],
      densityScaleRange: [0.75, 1.2],
    },
    randomization: { angleJitterDeg: 7, scaleJitter: 0.1, curvatureJitter: 0.12 },
  },
  {
    schemaVersion: 1,
    id: 'sunflower-helianthus',
    commonName: 'Girassol',
    scientificName: 'Helianthus annuus',
    category: 'flower',
    legacySpeciesHint: 'sunflower',
    branching: {
      architecture: 'hierarchical-tiers',
      crownEnvelope: 'columnar',
      apicalDominance: 0.96,
      maxOrder: 1,
      branchAngleDeg: 48,
      pipeModelExponent: 2.0,
      gravitropism: 0.15,
      phototropism: 0.75,
      trunkHeightMeters: 1.85,
      trunkBaseRadiusMeters: 0.022,
      crownRadiusMeters: 0.36,
    },
    leaf: {
      enabled: true,
      compound: 'simple',
      shape: 'cordate',
      margin: 'serrate',
      lengthMeters: 0.24,
      widthMeters: 0.19,
      longitudinalCurve: 0.28,
      transverseCup: 0.14,
      marginUndulation: 0.12,
      veinRelief: 0.72,
      thicknessMeters: 0.0018,
      phyllotaxis: 'fibonacci-spiral',
      primaryColorHex: '#3f762b',
      secondaryColorHex: '#639b3d',
    },
    flower: {
      enabled: true,
      symmetry: 'composite',
      inflorescence: 'capitulum',
      petalCount: 34,
      whorls: 2,
      petalLengthMeters: 0.095,
      petalWidthMeters: 0.026,
      sepalCount: 21,
      stamenCount: 89,
      petalColorHex: '#f6bc1c',
      centerColorHex: '#3d2412',
      floralCount: 1,
    },
    materials: {
      barkFamily: 'smooth-green',
      barkColorHex: '#507d34',
      barkRoughness: 0.68,
      leafRoughness: 0.62,
      leafTranslucency: 0.42,
      petalSheen: 0.4,
      mossAmount: 0,
      lichenAmount: 0,
    },
    maturity: {
      minAgeYears: 1,
      adultAgeYears: 1,
      maxAgeYears: 2,
      heightScaleRange: [0.55, 1.3],
      girthScaleRange: [0.6, 1.3],
      densityScaleRange: [0.8, 1.15],
    },
    randomization: { angleJitterDeg: 8, scaleJitter: 0.14, curvatureJitter: 0.15 },
  },
  {
    schemaVersion: 1,
    id: 'daisy-bellis',
    commonName: 'Margarida',
    scientificName: 'Leucanthemum vulgare',
    category: 'flower',
    legacySpeciesHint: 'daisy',
    branching: {
      architecture: 'rosette',
      crownEnvelope: 'dome',
      apicalDominance: 0.7,
      maxOrder: 2,
      branchAngleDeg: 32,
      pipeModelExponent: 1.9,
      gravitropism: 0.2,
      phototropism: 0.6,
      trunkHeightMeters: 0.46,
      trunkBaseRadiusMeters: 0.004,
      crownRadiusMeters: 0.22,
    },
    leaf: {
      enabled: true,
      compound: 'simple',
      shape: 'lobed',
      margin: 'scalloped',
      lengthMeters: 0.085,
      widthMeters: 0.028,
      longitudinalCurve: 0.2,
      transverseCup: 0.1,
      marginUndulation: 0.08,
      veinRelief: 0.45,
      thicknessMeters: 0.001,
      phyllotaxis: 'fibonacci-spiral',
      primaryColorHex: '#3b742c',
      secondaryColorHex: '#5e9640',
    },
    flower: {
      enabled: true,
      symmetry: 'composite',
      inflorescence: 'capitulum',
      petalCount: 21,
      whorls: 1,
      petalLengthMeters: 0.036,
      petalWidthMeters: 0.0095,
      sepalCount: 13,
      stamenCount: 55,
      petalColorHex: '#faf8f2',
      centerColorHex: '#eeb31c',
      floralCount: 5,
    },
    materials: {
      barkFamily: 'smooth-green',
      barkColorHex: '#4b7e34',
      barkRoughness: 0.58,
      leafRoughness: 0.5,
      leafTranslucency: 0.46,
      petalSheen: 0.44,
      mossAmount: 0,
      lichenAmount: 0,
    },
    maturity: {
      minAgeYears: 1,
      adultAgeYears: 1,
      maxAgeYears: 3,
      heightScaleRange: [0.6, 1.2],
      girthScaleRange: [0.7, 1.15],
      densityScaleRange: [0.75, 1.2],
    },
    randomization: { angleJitterDeg: 10, scaleJitter: 0.16, curvatureJitter: 0.16 },
  },
  {
    schemaVersion: 1,
    id: 'cactus-saguaro',
    commonName: 'Cacto Colunar',
    scientificName: 'Carnegiea gigantea',
    category: 'succulent',
    legacySpeciesHint: 'saguaro',
    branching: {
      architecture: 'lsystem',
      crownEnvelope: 'columnar',
      apicalDominance: 0.9,
      maxOrder: 2,
      branchAngleDeg: 72,
      pipeModelExponent: 1.75,
      gravitropism: 0.62,
      phototropism: 0.25,
      trunkHeightMeters: 2.6,
      trunkBaseRadiusMeters: 0.18,
      crownRadiusMeters: 0.9,
      lsystemPreset: 'cactus',
    },
    leaf: {
      enabled: false,
      compound: 'simple',
      shape: 'linear',
      margin: 'spiny',
      lengthMeters: 0.024,
      widthMeters: 0.002,
      longitudinalCurve: 0,
      transverseCup: 0,
      marginUndulation: 0,
      veinRelief: 0,
      thicknessMeters: 0.001,
      phyllotaxis: 'helical',
      primaryColorHex: '#d8ceb0',
      secondaryColorHex: '#b4a582',
    },
    flower: {
      enabled: true,
      symmetry: 'radial',
      inflorescence: 'cluster',
      petalCount: 16,
      whorls: 2,
      petalLengthMeters: 0.042,
      petalWidthMeters: 0.016,
      sepalCount: 8,
      stamenCount: 24,
      petalColorHex: '#f9f2dc',
      centerColorHex: '#e6b82e',
      floralCount: 4,
    },
    materials: {
      barkFamily: 'ribbed-cactus',
      barkColorHex: '#3f7644',
      barkRoughness: 0.56,
      leafRoughness: 0.5,
      leafTranslucency: 0.12,
      petalSheen: 0.3,
      mossAmount: 0,
      lichenAmount: 0.04,
    },
    maturity: {
      minAgeYears: 1,
      adultAgeYears: 35,
      maxAgeYears: 120,
      heightScaleRange: [0.3, 1.45],
      girthScaleRange: [0.45, 1.4],
      densityScaleRange: [0.6, 1.1],
    },
    randomization: { angleJitterDeg: 10, scaleJitter: 0.14, curvatureJitter: 0.12 },
  },
  {
    schemaVersion: 1,
    id: 'vine-ivy',
    commonName: 'Trepadeira Hera',
    scientificName: 'Hedera helix',
    category: 'vine',
    legacySpeciesHint: 'ivy-vine',
    branching: {
      architecture: 'climbing-vine',
      crownEnvelope: 'wall-arch',
      apicalDominance: 0.62,
      maxOrder: 3,
      branchAngleDeg: 46,
      pipeModelExponent: 1.9,
      gravitropism: 0.12,
      phototropism: 0.58,
      trunkHeightMeters: 2.8,
      trunkBaseRadiusMeters: 0.014,
      crownRadiusMeters: 1.35,
      lsystemPreset: 'vine',
    },
    leaf: {
      enabled: true,
      compound: 'simple',
      shape: 'lobed',
      margin: 'entire',
      lengthMeters: 0.088,
      widthMeters: 0.082,
      longitudinalCurve: 0.14,
      transverseCup: 0.1,
      marginUndulation: 0.1,
      veinRelief: 0.72,
      thicknessMeters: 0.0014,
      phyllotaxis: 'alternate',
      primaryColorHex: '#28592a',
      secondaryColorHex: '#4f8241',
    },
    flower: {
      enabled: true,
      symmetry: 'radial',
      inflorescence: 'umbel',
      petalCount: 5,
      whorls: 1,
      petalLengthMeters: 0.012,
      petalWidthMeters: 0.007,
      sepalCount: 5,
      stamenCount: 5,
      petalColorHex: '#c8d66e',
      centerColorHex: '#92a83c',
      floralCount: 8,
    },
    materials: {
      barkFamily: 'woody-vine',
      barkColorHex: '#5a4e3c',
      barkRoughness: 0.78,
      leafRoughness: 0.36,
      leafTranslucency: 0.34,
      petalSheen: 0.2,
      mossAmount: 0.16,
      lichenAmount: 0.08,
    },
    maturity: {
      minAgeYears: 1,
      adultAgeYears: 6,
      maxAgeYears: 30,
      heightScaleRange: [0.4, 1.5],
      girthScaleRange: [0.5, 1.4],
      densityScaleRange: [0.55, 1.25],
    },
    randomization: { angleJitterDeg: 20, scaleJitter: 0.22, curvatureJitter: 0.28 },
  },
];

export function listSpeciesDefinitions(): readonly SpeciesDefinition[] {
  return CURATED_SPECIES_DEFINITIONS;
}

export function getSpeciesDefinition(id: string): SpeciesDefinition | undefined {
  return CURATED_SPECIES_DEFINITIONS.find(
    entry => entry.id === id || entry.legacySpeciesHint === id,
  );
}
