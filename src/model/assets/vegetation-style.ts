import { isRecord } from './contract';

export const treeStyles = ['faceted', 'cartoon'] as const;
export const shrubArtStyles = ['cartoon', 'stylized'] as const;

export type TreeStyle = typeof treeStyles[number];
export type ShrubArtStyle = typeof shrubArtStyles[number];
export type VegetationStyle = TreeStyle | ShrubArtStyle;

export const styleNames: Record<VegetationStyle, string> = {
  faceted: 'PBR Estúdio',
  stylized: 'PBR Estúdio',
  cartoon: 'Cartoon Cozy',
};

export interface StyleOptions {
  detail?: number;
  leafCoverage?: number;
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
};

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
    if (isInvalidNumber || isInvalidInteger) {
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
  if (style === 'cartoon' && options?.detail !== undefined) {
    const factor = lod === 0 ? 1 : lod === 1 ? 0.65 : 0.36;
    return Math.max(4, Math.round(options.detail * factor));
  }
  return original;
}

export function styleLeafCoverage(_style: VegetationStyle, options: StyleOptions | undefined): number {
  return options?.leafCoverage ?? 1;
}
