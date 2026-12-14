export const impostorProjectionModes = [
  'octahedral-hemi',
  'octahedral-full',
  'turntable-25d',
] as const;

export type ImpostorProjectionMode = typeof impostorProjectionModes[number];

export const photo3dTechniques = [
  'depth-relief',
  'crossed-cards',
  'layered-slices',
  'axial-lathe',
  'voxel-sculpt',
] as const;

export type Photo3dTechnique = typeof photo3dTechniques[number];

export const impostorPresets = [
  'lod3-octahedral',
  'hd2d-turntable-16',
  'isometric-8dir',
  'retro-doom-8dir',
  'topdown-rts-16',
] as const;

export type ImpostorPresetId = typeof impostorPresets[number];

export const impostorAlphaModes = ['cutout', 'dither'] as const;
export type ImpostorAlphaMode = typeof impostorAlphaModes[number];

export const impostorDepthWriteModes = ['flat', 'surface'] as const;
export type ImpostorDepthWriteMode = typeof impostorDepthWriteModes[number];

export const impostorDiagnosticChannels = ['lit', 'albedo', 'coverage', 'normal', 'depth', 'weights'] as const;
export type ImpostorDiagnosticChannel = typeof impostorDiagnosticChannels[number];

export interface ImpostorBakeConfig {
  mode: ImpostorProjectionMode;
  gridCols: number;
  gridRows: number;
  frameResolution: number;
  elevationDeg: number;
  litAlbedo: boolean;
  pixelArtMode: boolean;
  pixelGridSize: number;
  outlinePixels: number;
  depthParallaxStrength: number;
  alphaCutoff: number;
  bleedIterations: number;
  blendFrames: boolean;
  supersample: 1 | 2;
  alphaMode: ImpostorAlphaMode;
  depthWriteMode: ImpostorDepthWriteMode;
  diagnosticChannel: ImpostorDiagnosticChannel;
}

export interface ImpostorPresetSpec {
  id: ImpostorPresetId;
  label: string;
  subtitle: string;
  targetUse: string;
  config: ImpostorBakeConfig;
}

export const IMPOSTOR_PRESET_CATALOG: readonly ImpostorPresetSpec[] = [
  {
    id: 'lod3-octahedral',
    label: 'LOD3 Octaédrico 8×8 HD',
    subtitle: 'Hemisfério completo 64 vistas com depth-warp contínuo sem cortes ao girar',
    targetUse: '3D Open-World / LOD3',
    config: {
      mode: 'octahedral-hemi',
      gridCols: 8,
      gridRows: 8,
      frameResolution: 256,
      elevationDeg: 0,
      litAlbedo: false,
      pixelArtMode: false,
      pixelGridSize: 64,
      outlinePixels: 0,
      depthParallaxStrength: 0.42,
      alphaCutoff: 0.38,
      bleedIterations: 8,
      blendFrames: true,
      supersample: 1,
      alphaMode: 'cutout',
      depthWriteMode: 'flat',
      diagnosticChannel: 'lit',
    },
  },
  {
    id: 'hd2d-turntable-16',
    label: 'HD-2D 24 Direções (22°)',
    subtitle: 'Spritesheet 360° ultra-fluido com interpolação depth-warp e normal map',
    targetUse: 'Games 2.5D / HD-2D',
    config: {
      mode: 'turntable-25d',
      gridCols: 6,
      gridRows: 4,
      frameResolution: 256,
      elevationDeg: 22,
      litAlbedo: false,
      pixelArtMode: false,
      pixelGridSize: 96,
      outlinePixels: 0,
      depthParallaxStrength: 0.34,
      alphaCutoff: 0.38,
      bleedIterations: 8,
      blendFrames: true,
      supersample: 1,
      alphaMode: 'cutout',
      depthWriteMode: 'flat',
      diagnosticChannel: 'lit',
    },
  },
  {
    id: 'isometric-8dir',
    label: 'Isométrico 16 Direções (35°)',
    subtitle: 'Ângulo dimétrico nítido para RPGs isométricos e táticos sem travas',
    targetUse: 'RPG Isométrico / Tático',
    config: {
      mode: 'turntable-25d',
      gridCols: 4,
      gridRows: 4,
      frameResolution: 256,
      elevationDeg: 35.26,
      litAlbedo: true,
      pixelArtMode: false,
      pixelGridSize: 96,
      outlinePixels: 0,
      depthParallaxStrength: 0.30,
      alphaCutoff: 0.38,
      bleedIterations: 8,
      blendFrames: true,
      supersample: 1,
      alphaMode: 'cutout',
      depthWriteMode: 'flat',
      diagnosticChannel: 'lit',
    },
  },
  {
    id: 'retro-doom-8dir',
    label: 'Retro 2.5D Pixel Art (8 Dir)',
    subtitle: 'Billboards pixelados com contorno nítido estilo Boomer Shooter / GBA',
    targetUse: 'Retro 2.5D / Pixel Art',
    config: {
      mode: 'turntable-25d',
      gridCols: 4,
      gridRows: 2,
      frameResolution: 256,
      elevationDeg: 10,
      litAlbedo: true,
      pixelArtMode: true,
      pixelGridSize: 64,
      outlinePixels: 1,
      depthParallaxStrength: 0.0,
      alphaCutoff: 0.45,
      bleedIterations: 4,
      blendFrames: false,
      supersample: 1,
      alphaMode: 'cutout',
      depthWriteMode: 'flat',
      diagnosticChannel: 'lit',
    },
  },
  {
    id: 'topdown-rts-16',
    label: 'Top-Down 3/4 (24 Dir · 52°)',
    subtitle: 'Câmera elevada suave para estratégia, fazendinha e sobrevivência',
    targetUse: 'RTS / Cozy Top-Down',
    config: {
      mode: 'turntable-25d',
      gridCols: 6,
      gridRows: 4,
      frameResolution: 256,
      elevationDeg: 52,
      litAlbedo: false,
      pixelArtMode: false,
      pixelGridSize: 80,
      outlinePixels: 0,
      depthParallaxStrength: 0.32,
      alphaCutoff: 0.40,
      bleedIterations: 8,
      blendFrames: true,
      supersample: 1,
      alphaMode: 'cutout',
      depthWriteMode: 'flat',
      diagnosticChannel: 'lit',
    },
  },
];

export const voxelSculptProfiles = [
  'organic-canopy',
  'ellipsoid',
  'cylindrical',
  'pyramidal',
  'flat-slab',
] as const;

export type VoxelSculptProfile = typeof voxelSculptProfiles[number];

export const voxelPalettePresets = [
  'original',
  'botanical-vivid',
  'cozy-pastel',
  'retro-pico',
] as const;

export type VoxelPalettePreset = typeof voxelPalettePresets[number];

export interface Photo3dReconstructionConfig {
  technique: Photo3dTechnique;
  bgRemovalEnabled: boolean;
  bgThreshold: number;
  depthStrength: number;
  shadingWeight: number;
  smoothIterations: number;
  meshResolution: number;
  cardCount: number;
  cardBend: number;
  sliceCount: number;
  latheSegments: number;
  voxelResolution: number;
  voxelProfile?: VoxelSculptProfile;
  voxelSymmetry360?: boolean;
  voxelDepthScale?: number;
  voxelAoStrength?: number;
  voxelBevelGap?: number;
  voxelColorLevels?: number;
  voxelSurfaceNoise?: number;
  voxelHollowInterior?: boolean;
  voxelPalettePreset?: VoxelPalettePreset;
  targetHeightMeters: number;
  doubleSidedRelief: boolean;
}

export const DEFAULT_PHOTO3D_CONFIG: Photo3dReconstructionConfig = {
  technique: 'depth-relief',
  bgRemovalEnabled: true,
  bgThreshold: 0.16,
  depthStrength: 0.34,
  shadingWeight: 0.28,
  smoothIterations: 3,
  meshResolution: 68,
  cardCount: 3,
  cardBend: 0.14,
  sliceCount: 8,
  latheSegments: 28,
  voxelResolution: 34,
  voxelProfile: 'organic-canopy',
  voxelSymmetry360: false,
  voxelDepthScale: 1.0,
  voxelAoStrength: 0.56,
  voxelBevelGap: 0,
  voxelColorLevels: 16,
  voxelSurfaceNoise: 0.22,
  voxelHollowInterior: false,
  voxelPalettePreset: 'original',
  targetHeightMeters: 2.2,
  doubleSidedRelief: true,
};

export interface Photo3dTechniqueInfo {
  id: Photo3dTechnique;
  label: string;
  badge: string;
  description: string;
  bestFor: string;
}

export const PHOTO3D_TECHNIQUE_CATALOG: readonly Photo3dTechniqueInfo[] = [
  {
    id: 'depth-relief',
    label: 'Relevo 2.5D Inflado',
    badge: 'Volumétrico',
    description:
      'Estima profundidade por transformada de distância + sombreamento e esculpe uma malha 3D fechada frente/verso.',
    bestFor: 'Flores, arbustos, frutas e props orgânicos de foto única',
  },
  {
    id: 'crossed-cards',
    label: 'Cartões Cruzados (Star)',
    badge: 'Ultra-leve',
    description:
      'Planos cruzados curvos (2 a 4 lâminas) com normal map derivado da foto e pivô aterrado no solo.',
    bestFor: 'Folhagens, capins, flores e games mobile/2.5D (4–16 tris)',
  },
  {
    id: 'layered-slices',
    label: 'Camadas Parallax (Slices)',
    badge: 'HD-2D',
    description:
      'Fatia a foto em múltiplas camadas paralelas por banda de profundidade para efeito volumétrico real.',
    bestFor: 'Cenas HD-2D, plataformas 2.5D e folhagens com parallax',
  },
  {
    id: 'axial-lathe',
    label: 'Revolução 360° (Lathe)',
    badge: 'Sólido 3D',
    description:
      'Extrai a silhueta lateral da foto e revoluciona em 360° com mapeamento UV cilíndrico contínuo.',
    bestFor: 'Árvores simétricas, troncos, cogumelos, cactos, frutas e pinhas',
  },
  {
    id: 'voxel-sculpt',
    label: 'Escultura Voxel 3D',
    badge: 'Estilizado',
    description:
      'Converte a foto e seu volume de profundidade em voxels 3D com remoção de faces internas e cor por vértice.',
    bestFor: 'Games voxel/cozy, protótipos e assets estilizados prontos para GLB',
  },
];

export function clampImpostorConfig(input: Partial<ImpostorBakeConfig>): ImpostorBakeConfig {
  const base = IMPOSTOR_PRESET_CATALOG[0]!.config;
  const mode =
    input.mode && (impostorProjectionModes as readonly string[]).includes(input.mode)
      ? input.mode
      : base.mode;
  const clampInt = (value: number | undefined, fallback: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(Number.isFinite(value) ? (value as number) : fallback)));
  const clampNum = (value: number | undefined, fallback: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Number.isFinite(value) ? (value as number) : fallback));

  const gridCols = clampInt(input.gridCols, base.gridCols, 2, 12);
  const gridRows =
    mode === 'turntable-25d'
      ? clampInt(input.gridRows, base.gridRows, 1, 8)
      : gridCols;

  const alphaMode: ImpostorAlphaMode =
    input.alphaMode && (impostorAlphaModes as readonly string[]).includes(input.alphaMode)
      ? input.alphaMode
      : base.alphaMode;
  const depthWriteMode: ImpostorDepthWriteMode =
    input.depthWriteMode && (impostorDepthWriteModes as readonly string[]).includes(input.depthWriteMode)
      ? input.depthWriteMode
      : base.depthWriteMode;
  const diagnosticChannel: ImpostorDiagnosticChannel =
    input.diagnosticChannel && (impostorDiagnosticChannels as readonly string[]).includes(input.diagnosticChannel)
      ? input.diagnosticChannel
      : base.diagnosticChannel;
  const supersample: 1 | 2 = input.supersample === 2 ? 2 : 1;

  return {
    mode,
    gridCols,
    gridRows,
    frameResolution: clampInt(input.frameResolution, base.frameResolution, 64, 512),
    elevationDeg: clampNum(input.elevationDeg, base.elevationDeg, 0, 75),
    litAlbedo: input.litAlbedo ?? base.litAlbedo,
    pixelArtMode: input.pixelArtMode ?? base.pixelArtMode,
    pixelGridSize: clampInt(input.pixelGridSize, base.pixelGridSize, 24, 192),
    outlinePixels: clampInt(input.outlinePixels, base.outlinePixels, 0, 3),
    depthParallaxStrength: clampNum(input.depthParallaxStrength, base.depthParallaxStrength, 0, 0.85),
    alphaCutoff: clampNum(input.alphaCutoff, base.alphaCutoff, 0.05, 0.9),
    bleedIterations: clampInt(input.bleedIterations, base.bleedIterations, 0, 12),
    blendFrames: input.blendFrames ?? base.blendFrames,
    supersample,
    alphaMode,
    depthWriteMode,
    diagnosticChannel,
  };
}
