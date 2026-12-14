export const spriteStackSheetLayouts = [
  'horizontal-strip',
  'vertical-strip',
  'compact-grid',
] as const;

export type SpriteStackSheetLayout = typeof spriteStackSheetLayouts[number];

export const spriteStackPresets = [
  'classic-25d-32',
  'retro-gba-24',
  'pico-mini-16',
  'hd2d-botanical-48',
  'ultra-voxel-64',
] as const;

export type SpriteStackPresetId = typeof spriteStackPresets[number];

export interface SpriteStackConfig {
  sliceCount: number;
  sliceResolution: number;
  sheetLayout: SpriteStackSheetLayout;
  sliceOverlap: number;
  pixelArtMode: boolean;
  colorLevels: number;
  outlinePixels: number;
  heightShading: number;
  layerSpacingPx: number;
  pitchDeg: number;
  dropShadow: boolean;
}

export interface SpriteStackPresetSpec {
  id: SpriteStackPresetId;
  label: string;
  badge: string;
  description: string;
  config: SpriteStackConfig;
}

export const SPRITE_STACK_PRESET_CATALOG: readonly SpriteStackPresetSpec[] = [
  {
    id: 'classic-25d-32',
    label: 'Clássico 2.5D (32 × 64px)',
    badge: 'Padrão',
    description: 'Equilíbrio ideal entre volume contínuo e estética retrô inspirada em sprite-stacking.',
    config: {
      sliceCount: 32,
      sliceResolution: 64,
      sheetLayout: 'horizontal-strip',
      sliceOverlap: 1.45,
      pixelArtMode: true,
      colorLevels: 18,
      outlinePixels: 1,
      heightShading: 0.22,
      layerSpacingPx: 1.4,
      pitchDeg: 42,
      dropShadow: true,
    },
  },
  {
    id: 'retro-gba-24',
    label: 'Retrô GBA / Top-Down (24 × 48px)',
    badge: 'Pixel Art',
    description: 'Fatias marcadas, paleta quantizada e contorno nítido para RPGs top-down 16/32-bit.',
    config: {
      sliceCount: 24,
      sliceResolution: 48,
      sheetLayout: 'horizontal-strip',
      sliceOverlap: 1.5,
      pixelArtMode: true,
      colorLevels: 12,
      outlinePixels: 1,
      heightShading: 0.24,
      layerSpacingPx: 1.6,
      pitchDeg: 46,
      dropShadow: true,
    },
  },
  {
    id: 'pico-mini-16',
    label: 'Mini Arcade (16 × 32px)',
    badge: 'Ultra-leve',
    description: 'Spritesheet minúsculo de 16 camadas pronto para PICO-8, TIC-80, Love2D e GameMaker.',
    config: {
      sliceCount: 16,
      sliceResolution: 32,
      sheetLayout: 'horizontal-strip',
      sliceOverlap: 1.65,
      pixelArtMode: true,
      colorLevels: 10,
      outlinePixels: 1,
      heightShading: 0.26,
      layerSpacingPx: 1.8,
      pitchDeg: 48,
      dropShadow: true,
    },
  },
  {
    id: 'hd2d-botanical-48',
    label: 'HD-2D Botânico (48 × 96px)',
    badge: 'Alta Definição',
    description: 'Alta fidelidade de galhos, flores e folhas empilhadas em grade compacta para Godot/Unity.',
    config: {
      sliceCount: 48,
      sliceResolution: 96,
      sheetLayout: 'compact-grid',
      sliceOverlap: 1.4,
      pixelArtMode: false,
      colorLevels: 28,
      outlinePixels: 0,
      heightShading: 0.28,
      layerSpacingPx: 1.15,
      pitchDeg: 38,
      dropShadow: true,
    },
  },
  {
    id: 'ultra-voxel-64',
    label: 'Ultra Volumétrico (64 × 96px)',
    badge: '64 Fatias',
    description: 'Empilhamento denso de 64 cortes horizontais para silhuetas botânicas ultra suaves.',
    config: {
      sliceCount: 64,
      sliceResolution: 96,
      sheetLayout: 'compact-grid',
      sliceOverlap: 1.35,
      pixelArtMode: false,
      colorLevels: 32,
      outlinePixels: 0,
      heightShading: 0.26,
      layerSpacingPx: 0.95,
      pitchDeg: 36,
      dropShadow: true,
    },
  },
];

export const DEFAULT_SPRITE_STACK_CONFIG: SpriteStackConfig = {
  ...SPRITE_STACK_PRESET_CATALOG[0]!.config,
};

export function clampSpriteStackConfig(input: Partial<SpriteStackConfig>): SpriteStackConfig {
  const base = DEFAULT_SPRITE_STACK_CONFIG;
  const clampInt = (v: number | undefined, fb: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(Number.isFinite(v) ? (v as number) : fb)));
  const clampNum = (v: number | undefined, fb: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Number.isFinite(v) ? (v as number) : fb));

  const sheetLayout: SpriteStackSheetLayout =
    input.sheetLayout && (spriteStackSheetLayouts as readonly string[]).includes(input.sheetLayout)
      ? input.sheetLayout
      : base.sheetLayout;

  return {
    sliceCount: clampInt(input.sliceCount, base.sliceCount, 8, 64),
    sliceResolution: clampInt(input.sliceResolution, base.sliceResolution, 24, 128),
    sheetLayout,
    sliceOverlap: clampNum(input.sliceOverlap, base.sliceOverlap, 1.0, 2.2),
    pixelArtMode: input.pixelArtMode ?? base.pixelArtMode,
    colorLevels: clampInt(input.colorLevels, base.colorLevels, 6, 32),
    outlinePixels: clampInt(input.outlinePixels, base.outlinePixels, 0, 2),
    heightShading: clampNum(input.heightShading, base.heightShading, 0, 0.55),
    layerSpacingPx: clampNum(input.layerSpacingPx, base.layerSpacingPx, 0.5, 3.0),
    pitchDeg: clampNum(input.pitchDeg, base.pitchDeg, 15, 75),
    dropShadow: input.dropShadow ?? base.dropShadow,
  };
}
