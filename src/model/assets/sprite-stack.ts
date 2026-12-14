export const spriteStackPresetIds = [
  'pixel-cozy-32',
  'hd-voxel-48',
  'retro-micro-24',
  'tall-tree-56',
] as const;

export type SpriteStackPresetId = typeof spriteStackPresetIds[number];

export const spriteStackViewLayouts = ['compare', 'single', 'grove-9'] as const;
export type SpriteStackViewLayout = typeof spriteStackViewLayouts[number];

export const spriteStackSourceModes = ['gpu-slicer', 'four-view-carve'] as const;
export type SpriteStackSourceMode = typeof spriteStackSourceModes[number];

export const spriteStackStripChannels = ['albedo', 'normal'] as const;
export type SpriteStackStripChannel = typeof spriteStackStripChannels[number];

export interface SpriteStackBakeConfig {
  sourceMode: SpriteStackSourceMode;
  sliceResolution: number;
  sliceCount: number;
  sliceOverlap: number;
  dilatePixels: number;
  paletteColors: number;
  outlinePixels: number;
  bakeLighting: boolean;
  pitchDeg: number;
  layerSpread: number;
  pixelScale: number;
  shadingStrength: number;
  castGroundShadow: boolean;
  viewLayout: SpriteStackViewLayout;
}

export interface SpriteStackPresetSpec {
  readonly id: SpriteStackPresetId;
  readonly label: string;
  readonly badge: string;
  readonly subtitle: string;
  readonly config: SpriteStackBakeConfig;
}

export const SPRITE_STACK_PRESET_CATALOG: readonly SpriteStackPresetSpec[] = [
  {
    id: 'pixel-cozy-32',
    label: 'Cozy Pixel 32×32',
    badge: 'Indie 2.5D',
    subtitle: '32 fatias nítidas com contorno retrô e paleta equilibrada para top-down e RPGs',
    config: {
      sourceMode: 'gpu-slicer',
      sliceResolution: 32,
      sliceCount: 32,
      sliceOverlap: 0.55,
      dilatePixels: 1,
      paletteColors: 24,
      outlinePixels: 1,
      bakeLighting: true,
      pitchDeg: 42,
      layerSpread: 1.0,
      pixelScale: 5,
      shadingStrength: 0.42,
      castGroundShadow: true,
      viewLayout: 'compare',
    },
  },
  {
    id: 'hd-voxel-48',
    label: 'Voxel HD 48×48',
    badge: 'Alta Definição',
    subtitle: '44 fatias detalhadas com cor cheia e normal map suave para iluminação dinâmica',
    config: {
      sourceMode: 'gpu-slicer',
      sliceResolution: 48,
      sliceCount: 44,
      sliceOverlap: 0.5,
      dilatePixels: 0,
      paletteColors: 0,
      outlinePixels: 0,
      bakeLighting: false,
      pitchDeg: 38,
      layerSpread: 1.0,
      pixelScale: 4,
      shadingStrength: 0.65,
      castGroundShadow: true,
      viewLayout: 'compare',
    },
  },
  {
    id: 'retro-micro-24',
    label: 'Retro Micro 24×24',
    badge: '16-Bit',
    subtitle: 'Estilo compacto 24 px com 16 cores e contorno forte, ultra-leve para hordas e RTS',
    config: {
      sourceMode: 'gpu-slicer',
      sliceResolution: 24,
      sliceCount: 24,
      sliceOverlap: 0.65,
      dilatePixels: 1,
      paletteColors: 16,
      outlinePixels: 1,
      bakeLighting: true,
      pitchDeg: 46,
      layerSpread: 1.05,
      pixelScale: 6,
      shadingStrength: 0.35,
      castGroundShadow: true,
      viewLayout: 'compare',
    },
  },
  {
    id: 'tall-tree-56',
    label: 'Árvore Alta (56 Fatias)',
    badge: 'Copa Densa',
    subtitle: 'Mais camadas verticais para coníferas, palmeiras e copas altas sem degraus visíveis',
    config: {
      sourceMode: 'gpu-slicer',
      sliceResolution: 40,
      sliceCount: 56,
      sliceOverlap: 0.6,
      dilatePixels: 1,
      paletteColors: 32,
      outlinePixels: 0,
      bakeLighting: true,
      pitchDeg: 34,
      layerSpread: 0.85,
      pixelScale: 4,
      shadingStrength: 0.5,
      castGroundShadow: true,
      viewLayout: 'compare',
    },
  },
];

export const DEFAULT_SPRITE_STACK_CONFIG: SpriteStackBakeConfig = {
  ...SPRITE_STACK_PRESET_CATALOG[0]!.config,
};

export function clampSpriteStackConfig(
  input: Partial<SpriteStackBakeConfig>,
): SpriteStackBakeConfig {
  const base = DEFAULT_SPRITE_STACK_CONFIG;
  const clampInt = (value: number | undefined, fallback: number, min: number, max: number): number =>
    Math.max(min, Math.min(max, Math.round(Number.isFinite(value) ? (value as number) : fallback)));
  const clampNum = (value: number | undefined, fallback: number, min: number, max: number): number =>
    Math.max(min, Math.min(max, Number.isFinite(value) ? (value as number) : fallback));

  const sourceMode: SpriteStackSourceMode =
    input.sourceMode && (spriteStackSourceModes as readonly string[]).includes(input.sourceMode)
      ? input.sourceMode
      : base.sourceMode;

  const viewLayout: SpriteStackViewLayout =
    input.viewLayout && (spriteStackViewLayouts as readonly string[]).includes(input.viewLayout)
      ? input.viewLayout
      : base.viewLayout;

  const paletteRaw = clampInt(input.paletteColors, base.paletteColors, 0, 64);
  const paletteColors = paletteRaw > 0 && paletteRaw < 6 ? 6 : paletteRaw;

  return {
    sourceMode,
    sliceResolution: clampInt(input.sliceResolution, base.sliceResolution, 16, 96),
    sliceCount: clampInt(input.sliceCount, base.sliceCount, 8, 64),
    sliceOverlap: clampNum(input.sliceOverlap, base.sliceOverlap, 0, 1.25),
    dilatePixels: clampInt(input.dilatePixels, base.dilatePixels, 0, 1),
    paletteColors,
    outlinePixels: clampInt(input.outlinePixels, base.outlinePixels, 0, 1),
    bakeLighting: input.bakeLighting ?? base.bakeLighting,
    pitchDeg: clampNum(input.pitchDeg, base.pitchDeg, 15, 75),
    layerSpread: clampNum(input.layerSpread, base.layerSpread, 0.4, 2.0),
    pixelScale: clampInt(input.pixelScale, base.pixelScale, 2, 8),
    shadingStrength: clampNum(input.shadingStrength, base.shadingStrength, 0, 1),
    castGroundShadow: input.castGroundShadow ?? base.castGroundShadow,
    viewLayout,
  };
}
