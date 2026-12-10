import {
  isAssetLod,
  isBoundedNumber,
  isHexColor,
  isOption,
  isRecord,
  isValidSeed,
} from './contract';
import type { AssetLod } from './contract';
import { parseStyleOptions, shrubArtStyles } from './vegetation-style';
import type { ShrubArtStyle, StyleOptions } from './vegetation-style';

export const shrubTypes = ['round', 'spreading', 'upright', 'hedge', 'azalea', 'hydrangea'] as const;
export const shrubStages = ['foliage', 'bloom', 'bare'] as const;
export const shrubStyles = shrubArtStyles;

export type ShrubType = typeof shrubTypes[number];
export type ShrubStage = typeof shrubStages[number];
export type ShrubStyle = ShrubArtStyle;
export type ShrubFoliageMode = 'individual' | 'hybrid';
export type ShrubGeneratorVersion = 1 | 2 | 3;

export interface ShrubParameters {
  type: ShrubType;
  height: number;
  width: number;
  depth: number;
  stemCount: number;
  density: number;
  leafSize: number;
  irregularity: number;
  flowerDensity: number;
  flowerSize: number;
  flowerColor: string;
  leafColor: string;
  barkColor?: string;
  surfaceRoughness?: number;
  foliageTranslucency?: number;
  stage: ShrubStage;
}

export interface ShrubRefinement {
  baseFill: number;
  crownFill: number;
  detail: 'adaptive' | 'high';
}

export const boxwoodFields = [
  ['branchLevels', 'Níveis de ramificação', 1, 3, 3],
  ['branchAngle', 'Abertura dos ramos (°)', 20, 75, 48],
  ['baseSpread', 'Dispersão basal', 0.05, 0.45, 0.19],
  ['internode', 'Entrenó (m)', 0.015, 0.09, 0.035],
  ['leafWidthRatio', 'Largura relativa da folha', 0.35, 0.85, 0.57],
  ['leafCurl', 'Curvatura foliar', 0, 1, 0.40],
  ['leafGloss', 'Brilho das folhas', 0, 1, 0.35],
] as const;

export type BoxwoodOptions = { [Key in typeof boxwoodFields[number][0]]: number };
export const boxwoodDefaults = Object.fromEntries(
  boxwoodFields.map(([key, , , , defaultValue]) => [key, defaultValue]),
) as BoxwoodOptions;

export interface ShrubRecipe {
  refinement?: ShrubRefinement;
  foliageMode?: ShrubFoliageMode;
  generatorId: 'shrub';
  generatorVersion: ShrubGeneratorVersion;
  boxwood?: BoxwoodOptions;
  botany?: BoxwoodOptions;
  category: 'vegetation';
  style: ShrubStyle;
  styleOptions?: StyleOptions;
  seed: string;
  lod: AssetLod;
  parameters: ShrubParameters;
}

export const shrubNames: Record<ShrubType, string> = {
  round: 'Arredondado',
  spreading: 'Rasteiro',
  upright: 'Vertical',
  hedge: 'Cerca viva',
  azalea: 'Azaleia',
  hydrangea: 'Hortênsia',
};

export const shrubBaseFill: Record<ShrubType, number> = {
  round: 0.75,
  spreading: 0.85,
  upright: 0.55,
  hedge: 0.90,
  azalea: 0.65,
  hydrangea: 0.45,
};

export const shrubFields = [
  ['height', 'Altura (m)', 0.25, 3],
  ['width', 'Largura (m)', 0.3, 4],
  ['depth', 'Profundidade (m)', 0.3, 4],
  ['stemCount', 'Hastes', 3, 16],
  ['density', 'Densidade', 0.2, 1],
  ['leafSize', 'Tamanho da folha (m)', 0.04, 0.35],
  ['irregularity', 'Irregularidade', 0, 1],
  ['flowerDensity', 'Densidade floral', 0, 1],
  ['flowerSize', 'Tamanho floral (m)', 0.04, 0.3],
] as const;

const baseShrubParameters: ShrubParameters = {
  type: 'round',
  height: 1,
  width: 1.55,
  depth: 1.3,
  stemCount: 7,
  density: 0.85,
  leafSize: 0.13,
  irregularity: 0.4,
  flowerDensity: 0.6,
  flowerSize: 0.12,
  flowerColor: '#e87ca8',
  leafColor: '#65974d',
  stage: 'foliage',
};

const shrubPresetVariations: Record<ShrubType, Partial<ShrubParameters>> = {
  round: {},
  spreading: { height: 0.55, width: 2.1, depth: 1.6 },
  upright: { height: 1.8, width: 0.85, depth: 0.85, stemCount: 9 },
  hedge: { height: 1.2, width: 2, depth: 0.8, irregularity: 0.12 },
  azalea: { stage: 'bloom', flowerDensity: 0.90, flowerColor: '#e2297b' },
  hydrangea: { stage: 'bloom', flowerDensity: 0.92, flowerSize: 0.245, flowerColor: '#4c82e6', leafSize: 0.19 },
};

const botanicalPresetsV3: Record<ShrubType, { parameters: Partial<ShrubParameters>; botany: Partial<BoxwoodOptions> }> = {
  round: {
    parameters: { height: 0.92, width: 1.18, depth: 1.08, stemCount: 9, leafSize: 0.072, density: 0.96, leafColor: '#4a7b2f' },
    botany: { branchLevels: 3 },
  },
  spreading: {
    parameters: { height: 0.44, width: 1.9, depth: 1.4, stemCount: 8, leafSize: 0.078, leafColor: '#477636' },
    botany: { branchAngle: 68, baseSpread: 0.34, branchLevels: 2, internode: 0.045, leafWidthRatio: 0.44 },
  },
  upright: {
    parameters: { height: 1.6, width: 0.82, depth: 0.8, stemCount: 8, leafSize: 0.095, leafColor: '#3f702d' },
    botany: { branchAngle: 27, branchLevels: 2, internode: 0.05, leafWidthRatio: 0.50 },
  },
  hedge: {
    parameters: { height: 1.1, width: 2, depth: 0.78, stemCount: 12, leafSize: 0.084, density: 1, leafColor: '#46742e' },
    botany: { branchAngle: 55, baseSpread: 0.28, branchLevels: 3, internode: 0.04 },
  },
  azalea: {
    parameters: { height: 0.88, width: 1.4, depth: 1.25, stemCount: 9, density: 0.96, leafSize: 0.088, leafColor: '#2e5b22', flowerSize: 0.125, flowerDensity: 0.90 },
    botany: { branchLevels: 2, branchAngle: 55, internode: 0.042, leafWidthRatio: 0.50 },
  },
  hydrangea: {
    parameters: { height: 1.05, width: 1.35, depth: 1.3, stemCount: 11, leafSize: 0.175, leafColor: '#2f6224', flowerSize: 0.25, flowerDensity: 0.92 },
    botany: { branchLevels: 2, branchAngle: 36, internode: 0.085, leafWidthRatio: 0.82, leafCurl: 0.55 },
  },
};

export function supportsShrubSprays(style: ShrubStyle): boolean {
  return style === 'stylized' || style === 'hand-painted' || style === 'retro-ps1';
}

export function createShrubRecipe(
  type: ShrubType = 'round',
  seed = 'PC-SHRUB-001',
  style: ShrubStyle = 'cartoon',
): ShrubRecipe {
  return {
    generatorId: 'shrub',
    generatorVersion: 1,
    category: 'vegetation',
    style,
    seed,
    lod: 0,
    parameters: { ...baseShrubParameters, ...shrubPresetVariations[type], type },
  };
}

export function createBoxwoodRecipe(seed = 'PC-BOXWOOD-002'): ShrubRecipe {
  const baseRecipe = createShrubRecipe('round', seed, 'stylized');
  return {
    ...baseRecipe,
    generatorVersion: 2,
    boxwood: { ...boxwoodDefaults },
    parameters: {
      ...baseRecipe.parameters,
      height: 0.9,
      width: 1.15,
      depth: 1.05,
      stemCount: 9,
      density: 0.94,
      leafSize: 0.055,
      leafColor: '#648e38',
    },
  };
}

/** New recipes use the botanical generator; historical V1/V2 recipes are unchanged. */
export function createBotanicalShrubRecipe(
  type: ShrubType = 'round',
  seed = 'PC-SHRUB-003',
  style: ShrubStyle = 'stylized',
): ShrubRecipe {
  const baseRecipe = createShrubRecipe(type, seed, style);
  const preset = botanicalPresetsV3[type];
  return {
    ...baseRecipe,
    generatorVersion: 3,
    foliageMode: supportsShrubSprays(style) ? 'hybrid' : 'individual',
    refinement: { baseFill: shrubBaseFill[type], crownFill: 0.65, detail: 'adaptive' },
    botany: { ...boxwoodDefaults, ...preset.botany },
    parameters: { ...baseRecipe.parameters, ...preset.parameters },
  };
}

function parseShrubParameters(rawParameters: Record<string, unknown>, generatorVersion: ShrubGeneratorVersion): ShrubParameters {
  const shrubType = shrubTypes.find(entry => entry === rawParameters.type);
  if (
    !shrubType
    || !isOption(rawParameters.stage, shrubStages)
    || !isHexColor(rawParameters.flowerColor)
    || !isHexColor(rawParameters.leafColor)
  ) {
    throw new Error('Tipo ou aparência inválida.');
  }

  const parsed: ShrubParameters = {
    ...createShrubRecipe(shrubType).parameters,
    stage: rawParameters.stage,
    flowerColor: rawParameters.flowerColor,
    leafColor: rawParameters.leafColor,
  };

  for (const [key, , minimum, maximum] of shrubFields) {
    const rawValue = rawParameters[key];
    const effectiveMin = generatorVersion >= 2 && key === 'density'
      ? 0
      : generatorVersion >= 2 && key === 'leafSize'
        ? 0.012
        : minimum;
    if (!isBoundedNumber(rawValue, effectiveMin, maximum) || (key === 'stemCount' && !Number.isInteger(rawValue))) {
      throw new Error(`Parâmetro de arbusto inválido: ${key}`);
    }
    parsed[key] = rawValue;
  }

  if (rawParameters.barkColor !== undefined) {
    if (!isHexColor(rawParameters.barkColor)) {
      throw new Error('Cor da casca inválida.');
    }
    parsed.barkColor = rawParameters.barkColor;
  }
  if (rawParameters.surfaceRoughness !== undefined) {
    if (!isBoundedNumber(rawParameters.surfaceRoughness, 0.15, 1)) {
      throw new Error('Rugosidade da superfície inválida.');
    }
    parsed.surfaceRoughness = rawParameters.surfaceRoughness;
  }
  if (rawParameters.foliageTranslucency !== undefined) {
    if (!isBoundedNumber(rawParameters.foliageTranslucency, 0, 1)) {
      throw new Error('Translucidez foliar inválida.');
    }
    parsed.foliageTranslucency = rawParameters.foliageTranslucency;
  }

  return parsed;
}

function parseBoxwoodBlock(input: unknown, missingMessage: string, invalidPrefix: string): BoxwoodOptions {
  if (!isRecord(input)) {
    throw new Error(missingMessage);
  }
  const result = { ...boxwoodDefaults };
  for (const [key, , minimum, maximum] of boxwoodFields) {
    const rawValue = input[key];
    if (!isBoundedNumber(rawValue, minimum, maximum) || (key === 'branchLevels' && !Number.isInteger(rawValue))) {
      throw new Error(`${invalidPrefix}: ${key}`);
    }
    result[key] = rawValue;
  }
  return result;
}

function parseShrubRefinement(rawRefinement: unknown, generatorVersion: ShrubGeneratorVersion): ShrubRefinement | undefined {
  if (rawRefinement === undefined) return undefined;
  if (generatorVersion !== 3 || !isRecord(rawRefinement)) {
    throw new Error('Refinamento de arbusto inválido.');
  }
  const { baseFill, crownFill, detail } = rawRefinement;
  if (
    !isBoundedNumber(baseFill, 0, 1)
    || !isBoundedNumber(crownFill, 0, 1)
    || (detail !== 'adaptive' && detail !== 'high')
  ) {
    throw new Error('Preenchimento ou detalhe inválido.');
  }
  return { baseFill, crownFill, detail };
}

export function parseShrubRecipe(value: unknown): ShrubRecipe {
  if (
    !isRecord(value)
    || value.generatorId !== 'shrub'
    || (value.generatorVersion !== 1 && value.generatorVersion !== 2 && value.generatorVersion !== 3)
    || value.category !== 'vegetation'
    || !isOption(value.style, shrubStyles)
    || !isValidSeed(value.seed)
    || !isAssetLod(value.lod)
    || !isRecord(value.parameters)
  ) {
    throw new Error('Receita de arbusto inválida.');
  }

  const parameters = parseShrubParameters(value.parameters, value.generatorVersion);
  let boxwood: BoxwoodOptions | undefined;
  if (value.generatorVersion === 2) {
    if (value.style !== 'stylized' || parameters.type !== 'round' || parameters.stage === 'bloom') {
      throw new Error('V2 experimental disponível para buxinho Stylized, sem florada.');
    }
    boxwood = parseBoxwoodBlock(value.boxwood, 'Configuração de buxinho ausente.', 'Parâmetro de buxinho inválido');
  }

  let botany: BoxwoodOptions | undefined;
  if (value.generatorVersion === 3) {
    if (parameters.stage === 'bloom' && parameters.type !== 'azalea' && parameters.type !== 'hydrangea') {
      throw new Error('Florada disponível para azaleia e hortênsia na V3.');
    }
    botany = parseBoxwoodBlock(value.botany, 'Configuração botânica ausente.', 'Parâmetro botânico inválido');
  }

  const foliageMode = value.foliageMode;
  if (foliageMode !== undefined && (value.generatorVersion !== 3 || (foliageMode !== 'individual' && foliageMode !== 'hybrid'))) {
    throw new Error('Representação de folhagem inválida.');
  }

  const refinement = parseShrubRefinement(value.refinement, value.generatorVersion);
  const styleOptions = parseStyleOptions(value.style, value.styleOptions);

  return {
    generatorId: 'shrub',
    generatorVersion: value.generatorVersion,
    ...(boxwood ? { boxwood } : {}),
    ...(botany ? { botany } : {}),
    ...(foliageMode === undefined ? {} : { foliageMode }),
    ...(refinement ? { refinement } : {}),
    category: 'vegetation',
    style: value.style,
    ...(styleOptions === undefined ? {} : { styleOptions }),
    seed: value.seed,
    lod: value.lod,
    parameters,
  };
}
