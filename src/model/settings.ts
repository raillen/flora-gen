export type ShaderMode = 'standard' | 'cartoon';

export interface ShaderSettings {
  mode: ShaderMode;
  celBands: number;
  outlineWidth: number;
  rimPower: number;
  sunAngle: number;
}

export interface ViewportSettings {
  isNight: boolean;
  autoRotate: boolean;
  showGrid: boolean;
  wireframe: boolean;
}
