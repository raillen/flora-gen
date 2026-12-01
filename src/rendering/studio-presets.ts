export type StudioBackdropId = 'studio-light' | 'studio-dark' | 'neutral-slate' | 'warm-atelier';

export interface StudioBackdropPreset {
  readonly id: StudioBackdropId;
  readonly label: string;
  readonly shortLabel: string;
  readonly swatchTop: string;
  readonly swatchBottom: string;
  readonly isDark: boolean;
  readonly skyTop: string;
  readonly skyHorizon: string;
  readonly skyGround: string;
  readonly fogColor: string;
  readonly fogDensity: number;
  readonly keyColor: string;
  readonly keyIntensity: number;
  readonly hemiSkyColor: string;
  readonly hemiGroundColor: string;
  readonly hemiIntensity: number;
  readonly rimColor: string;
  readonly rimIntensity: number;
  readonly ambientColor: string;
  readonly ambientIntensity: number;
  readonly gridMajor: string;
  readonly gridMinor: string;
  readonly shadowOpacity: number;
  readonly contactShadowOpacity: number;
  readonly exposure: number;
}

export const STUDIO_BACKDROP_PRESETS: readonly StudioBackdropPreset[] = [
  {
    id: 'studio-light',
    label: 'Estúdio Claro',
    shortLabel: 'Claro',
    swatchTop: '#f4f7fb',
    swatchBottom: '#dfe7f0',
    isDark: false,
    skyTop: '#e6eef7',
    skyHorizon: '#f2f6fb',
    skyGround: '#e2e9f1',
    fogColor: '#eef3f8',
    fogDensity: 0.0055,
    keyColor: '#fff5e4',
    keyIntensity: 1.55,
    hemiSkyColor: '#d9ecff',
    hemiGroundColor: '#7a8a7b',
    hemiIntensity: 0.65,
    rimColor: '#c4e0ff',
    rimIntensity: 0.38,
    ambientColor: '#ffffff',
    ambientIntensity: 0.10,
    gridMajor: '#c2cfde',
    gridMinor: '#dde6f0',
    shadowOpacity: 0.18,
    contactShadowOpacity: 0.30,
    exposure: 0.96,
  },
  {
    id: 'studio-dark',
    label: 'Estúdio Escuro',
    shortLabel: 'Escuro',
    swatchTop: '#111927',
    swatchBottom: '#1f2b3d',
    isDark: true,
    skyTop: '#0d1420',
    skyHorizon: '#182233',
    skyGround: '#0e141f',
    fogColor: '#151f2e',
    fogDensity: 0.007,
    keyColor: '#ffe7c4',
    keyIntensity: 1.75,
    hemiSkyColor: '#6d8cb8',
    hemiGroundColor: '#25312c',
    hemiIntensity: 0.56,
    rimColor: '#7eb7ff',
    rimIntensity: 0.68,
    ambientColor: '#8fa9cc',
    ambientIntensity: 0.12,
    gridMajor: '#33455e',
    gridMinor: '#212e42',
    shadowOpacity: 0.34,
    contactShadowOpacity: 0.45,
    exposure: 1.02,
  },
  {
    id: 'neutral-slate',
    label: 'Ardósia Neutra',
    shortLabel: 'Ardósia',
    swatchTop: '#cfd8e3',
    swatchBottom: '#b7c4d3',
    isDark: false,
    skyTop: '#c4cedb',
    skyHorizon: '#d7dfe9',
    skyGround: '#bac5d2',
    fogColor: '#d0d9e4',
    fogDensity: 0.005,
    keyColor: '#fff8ef',
    keyIntensity: 1.50,
    hemiSkyColor: '#e2ecfa',
    hemiGroundColor: '#6d7a77',
    hemiIntensity: 0.62,
    rimColor: '#d0e2f8',
    rimIntensity: 0.36,
    ambientColor: '#f5f8fc',
    ambientIntensity: 0.10,
    gridMajor: '#9aa9bc',
    gridMinor: '#bcc7d6',
    shadowOpacity: 0.22,
    contactShadowOpacity: 0.32,
    exposure: 0.95,
  },
  {
    id: 'warm-atelier',
    label: 'Ateliê Quente',
    shortLabel: 'Ateliê',
    swatchTop: '#f7f1e6',
    swatchBottom: '#e7dac6',
    isDark: false,
    skyTop: '#efe5d4',
    skyHorizon: '#f8f3e9',
    skyGround: '#e6d8c3',
    fogColor: '#f3ebdd',
    fogDensity: 0.0055,
    keyColor: '#ffe5be',
    keyIntensity: 1.62,
    hemiSkyColor: '#fff2de',
    hemiGroundColor: '#95856c',
    hemiIntensity: 0.62,
    rimColor: '#ffdfb0',
    rimIntensity: 0.42,
    ambientColor: '#fff8ec',
    ambientIntensity: 0.10,
    gridMajor: '#cfc0aa',
    gridMinor: '#e4d9c8',
    shadowOpacity: 0.20,
    contactShadowOpacity: 0.30,
    exposure: 0.95,
  },
];

export function getStudioBackdropPreset(id: StudioBackdropId): StudioBackdropPreset {
  return STUDIO_BACKDROP_PRESETS.find(preset => preset.id === id) ?? STUDIO_BACKDROP_PRESETS[0]!;
}
