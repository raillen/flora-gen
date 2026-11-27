import type { ArchitectureOptions } from './architecture';

export const optionValues = {
  roofType: ['flat', 'gable', 'hip', 'shed'],
  windowType: ['modern', 'panoramic', 'grid', 'arch', 'round'],
  balconyType: ['none', 'front', 'side', 'wrap'],
  railingType: ['glass', 'solid', 'bars'],
  wallTexture: ['stucco', 'brick', 'concrete', 'wood'],
} as const;

export type AssetColors = Record<'wall' | 'accent' | 'roof' | 'frame' | 'door' | 'glass', string>;

export interface BuildingParameters {
  floors: number;
  width: number;
  depth: number;
  floorHeight: number;
  foundationHeight: number;
  hasFloorTrim: boolean;
  hasCornerPillars: boolean;
  hasLouvers: boolean;
  hasArchitecturalDetails: boolean;
  topSetback: boolean;
  roofType: (typeof optionValues.roofType)[number];
  roofHeight: number;
  roofOverhang: number;
  hasChimney: boolean;
  hasAirConditioningUnits: boolean;
  hasSolarPanels: boolean;
  hasRoofGarden: boolean;
  windowType: (typeof optionValues.windowType)[number];
  windowWidth: number;
  windowHeight: number;
  windowColumns: number;
  windowFrame: number;
  hasFlowerBoxes: boolean;
  windowGlow: boolean;
  hasCurtains: boolean;
  doorType: 'modern' | 'double' | 'cartoon' | 'commercial';
  doorPosition: 'left' | 'center' | 'right';
  doorWidth: number;
  doorHeight: number;
  hasAwning: boolean;
  hasSteps: boolean;
  balconyType: (typeof optionValues.balconyType)[number];
  railingType: (typeof optionValues.railingType)[number];
  balconyDepth: number;
  showBase: boolean;
  showFoliage: boolean;
  basePadding: number;
  wallTexture: (typeof optionValues.wallTexture)[number];
  textureStrength: number;
  glassOpacity: number;
  colors: AssetColors;
  architecture?: Partial<ArchitectureOptions>;
}
