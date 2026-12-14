export const orthoScanMethods = [
  'ortho-shrinkwrap',
  'ortho-surface-nets',
  'ortho-voxel-hull',
] as const;

export type OrthoScanMethod = typeof orthoScanMethods[number];

export const orthoDepthSources = [
  'photo-estimated',
  'hybrid-depth',
] as const;

export type OrthoDepthSource = typeof orthoDepthSources[number];

export const orthoViewSetModes = [
  '6-ortho',
  '10-multi',
] as const;

export type OrthoViewSetMode = typeof orthoViewSetModes[number];

export interface OrthoScanConfig {
  method: OrthoScanMethod;
  viewSet: OrthoViewSetMode;
  depthSource: OrthoDepthSource;
  photoResolution: number;
  volumeResolution: number;
  shrinkWrapSubdivisions: number;
  atlasResolution: number;
  smoothIterations: number;
  depthCarveStrength: number;
  bgThreshold: number;
}

export const DEFAULT_ORTHO_SCAN_CONFIG: OrthoScanConfig = {
  method: 'ortho-surface-nets',
  viewSet: '10-multi',
  depthSource: 'hybrid-depth',
  photoResolution: 256,
  volumeResolution: 38,
  shrinkWrapSubdivisions: 3,
  atlasResolution: 512,
  smoothIterations: 2,
  depthCarveStrength: 0.72,
  bgThreshold: 0.14,
};

export interface OrthoScanMethodSpec {
  id: OrthoScanMethod;
  label: string;
  tag: string;
  description: string;
}

export const ORTHO_SCAN_METHOD_CATALOG: readonly OrthoScanMethodSpec[] = [
  {
    id: 'ortho-surface-nets',
    label: 'Surface Nets Volumétrico',
    tag: 'Orgânico 3D',
    description:
      'Esculpe um volume 3D pela interseção das projeções ortogonais e mapas de profundidade, extraindo uma malha orgânica contínua com textura UV assada.',
  },
  {
    id: 'ortho-shrinkwrap',
    label: 'Envoltória Shrink-Wrap',
    tag: 'Low-Poly Limpo',
    description:
      'Projeta uma malha esférica subdividida sobre a casca de profundidade das fotos ortogonais, gerando topologia fechada pronta para jogos.',
  },
  {
    id: 'ortho-voxel-hull',
    label: 'Voxel Carving Multi-Vista',
    tag: 'Estilizado',
    description:
      'Recorta voxels 3D diretamente pelas silhuetas e profundidades das múltiplas fotos com cores médias projetadas de todos os ângulos.',
  },
];

export function clampOrthoScanConfig(input: Partial<OrthoScanConfig>): OrthoScanConfig {
  const base = DEFAULT_ORTHO_SCAN_CONFIG;
  const clampInt = (v: number | undefined, fb: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(Number.isFinite(v) ? (v as number) : fb)));
  const clampNum = (v: number | undefined, fb: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Number.isFinite(v) ? (v as number) : fb));

  return {
    method:
      input.method && (orthoScanMethods as readonly string[]).includes(input.method)
        ? input.method
        : base.method,
    viewSet:
      input.viewSet && (orthoViewSetModes as readonly string[]).includes(input.viewSet)
        ? input.viewSet
        : base.viewSet,
    depthSource:
      input.depthSource && (orthoDepthSources as readonly string[]).includes(input.depthSource)
        ? input.depthSource
        : base.depthSource,
    photoResolution: clampInt(input.photoResolution, base.photoResolution, 128, 512),
    volumeResolution: clampInt(input.volumeResolution, base.volumeResolution, 20, 56),
    shrinkWrapSubdivisions: clampInt(input.shrinkWrapSubdivisions, base.shrinkWrapSubdivisions, 2, 4),
    atlasResolution: clampInt(input.atlasResolution, base.atlasResolution, 256, 1024),
    smoothIterations: clampInt(input.smoothIterations, base.smoothIterations, 0, 5),
    depthCarveStrength: clampNum(input.depthCarveStrength, base.depthCarveStrength, 0, 1),
    bgThreshold: clampNum(input.bgThreshold, base.bgThreshold, 0.04, 0.45),
  };
}
