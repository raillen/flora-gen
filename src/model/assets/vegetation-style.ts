import { isRecord } from './contract';

export const extraStyles = ['low-poly', 'hand-painted', 'toon', 'voxel', 'retro-ps1'] as const;
export const treeStyles = ['faceted', 'cartoon', ...extraStyles] as const;
export const shrubArtStyles = ['cartoon', 'stylized', ...extraStyles] as const;

export type TreeStyle = typeof treeStyles[number];
export type ShrubArtStyle = typeof shrubArtStyles[number];
export type VegetationStyle = TreeStyle | ShrubArtStyle;

export const styleNames: Record<VegetationStyle, string> = {
  faceted: 'Stylized HQ',
  stylized: 'Stylized denso',
  cartoon: 'Cartoon Cozy',
  'low-poly': 'Low Poly Faceted',
  'hand-painted': 'Hand Painted',
  toon: 'Toon Fantasy',
  voxel: 'Voxel',
  'retro-ps1': 'Retro PS1',
};

export interface StyleOptions {
  detail?: number;
  leafCoverage?: number;
  facets?: number;
  variation?: number;
  brushScale?: number;
  brushStrength?: number;
  bands?: number;
  saturation?: number;
  blockCount?: number;
  paletteSteps?: number;
  textureSize?: number;
  vertexGrid?: number;
}

export type StyleField = readonly [
  keyof StyleOptions,
  string,
  number,
  number,
  number,
  number,
];

export const styleFields: Record<VegetationStyle, readonly StyleField[]> = {
  faceted: [],
  stylized: [],
  cartoon: [
    ['detail', 'Suavidade da copa', 8, 20, 1, 14],
    ['leafCoverage', 'Cobertura de folhas', 0, 1.5, 0.05, 1],
  ],
  'low-poly': [
    ['facets', 'Resolução das facetas', 3, 9, 1, 5],
    ['variation', 'Variação de cor por face', 0, 1, 0.05, 0.35],
  ],
  'hand-painted': [
    ['brushScale', 'Escala das pinceladas', 1, 8, 0.25, 3],
    ['brushStrength', 'Intensidade da pintura', 0, 1, 0.05, 0.55],
  ],
  toon: [
    ['bands', 'Faixas de iluminação', 2, 5, 1, 3],
    ['saturation', 'Saturação', 0, 1.5, 0.05, 1.2],
  ],
  voxel: [
    ['blockCount', 'Blocos no maior eixo', 12, 44, 1, 28],
    ['paletteSteps', 'Tons por canal', 3, 12, 1, 6],
  ],
  'retro-ps1': [
    ['textureSize', 'Resolução da textura (px)', 16, 128, 16, 64],
    ['vertexGrid', 'Precisão da geometria', 24, 96, 1, 48],
    ['paletteSteps', 'Tons por canal', 4, 24, 1, 12],
  ],
};

const VALID_RETRO_TEXTURE_SIZES = [16, 32, 64, 128];

export function parseStyleOptions(style: VegetationStyle, input: unknown): StyleOptions | undefined {
  if (input === undefined) return undefined;
  if (!isRecord(input)) {
    throw new Error('Configuração de estilo inválida.');
  }

  const allowedFields = styleFields[style];
  for (const key of Object.keys(input)) {
    if (!allowedFields.some(field => field[0] === key)) {
      throw new Error(`Parâmetro não pertence ao estilo: ${key}`);
    }
  }

  const result: StyleOptions = {};
  for (const [key, , minimum, maximum, step] of allowedFields) {
    const value = input[key];
    if (value === undefined) continue;
    const isInvalidNumber = typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum;
    const isInvalidInteger = step >= 1 && !Number.isInteger(value);
    const isInvalidTextureSize = key === 'textureSize' && !VALID_RETRO_TEXTURE_SIZES.includes(value as number);
    if (isInvalidNumber || isInvalidInteger || isInvalidTextureSize) {
      throw new Error(`Parâmetro de estilo inválido: ${key}`);
    }
    result[key] = value;
  }
  return result;
}

export function styleValue(
  style: VegetationStyle,
  options: StyleOptions | undefined,
  key: keyof StyleOptions,
  fallback: number,
): number {
  return options?.[key] ?? styleFields[style].find(field => field[0] === key)?.[5] ?? fallback;
}

export function styleDetail(
  style: VegetationStyle,
  options: StyleOptions | undefined,
  original: number,
  lod: number,
): number {
  if (style === 'low-poly' || style === 'retro-ps1') {
    const factor = lod === 0 ? 1 : lod === 1 ? 0.75 : 0.6;
    return Math.max(3, Math.round(styleValue(style, options, 'facets', 5) * factor));
  }
  if (style === 'cartoon' && options?.detail !== undefined) {
    const factor = lod === 0 ? 1 : lod === 1 ? 0.65 : 0.36;
    return Math.max(4, Math.round(options.detail * factor));
  }
  return original;
}

export function styleLeafCoverage(style: VegetationStyle, options: StyleOptions | undefined): number {
  if (style === 'low-poly' || style === 'voxel') return 0;
  if (style === 'retro-ps1') return 0.12;
  if (style === 'toon') return 0.48;
  if (style === 'hand-painted') return 0.65;
  return options?.leafCoverage ?? 1;
}
