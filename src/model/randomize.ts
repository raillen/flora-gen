import type { BuildingParameters } from './parameters';
import { palettes } from './presets';

export function randomizeBuilding(parameters: BuildingParameters, random = Math.random): BuildingParameters {
  const choose = <Value>(values: readonly [Value, ...Value[]]): Value =>
    values[Math.floor(random() * values.length)] ?? values[0];
  const sampleRange = (minimum: number, maximum: number, step = 0.2): number =>
    Math.round((minimum + random() * (maximum - minimum)) / step) * step;

  const isBuilding = random() > 0.5;
  const palette = choose<(typeof palettes)[number]>(palettes);

  return {
    ...parameters,
    floors: isBuilding ? Math.floor(sampleRange(3, 8, 1)) : Math.floor(sampleRange(1, 3, 1)),
    width: sampleRange(4.6, 8.8, 0.2),
    depth: sampleRange(4.4, 7.6, 0.2),
    floorHeight: sampleRange(2.1, 2.7, 0.1),
    foundationHeight: sampleRange(0.3, 0.7, 0.05),
    hasFloorTrim: random() > 0.25,
    hasCornerPillars: random() > 0.45,
    hasLouvers: random() > 0.4,
    hasArchitecturalDetails: true,
    topSetback: isBuilding ? random() > 0.4 : random() > 0.65,
    roofType: isBuilding ? choose(['flat', 'flat', 'hip']) : choose(['flat', 'gable', 'hip', 'shed']),
    roofHeight: isBuilding ? sampleRange(0.4, 0.9, 0.1) : sampleRange(0.8, 2.0, 0.1),
    roofOverhang: sampleRange(0.15, 0.55, 0.05),
    hasChimney: !isBuilding && random() > 0.45,
    hasAirConditioningUnits: isBuilding || random() > 0.5,
    hasSolarPanels: random() > 0.5,
    hasRoofGarden: random() > 0.55,
    windowType: choose(['modern', 'panoramic', 'grid', 'arch', 'round']),
    windowWidth: sampleRange(0.9, 1.5, 0.1),
    windowHeight: sampleRange(0.9, 1.4, 0.1),
    windowColumns: Math.floor(sampleRange(2, 5, 1)),
    windowFrame: sampleRange(0.06, 0.12, 0.01),
    hasFlowerBoxes: !isBuilding && random() > 0.5,
    hasCurtains: true,
    doorType: isBuilding ? choose(['commercial', 'double', 'modern']) : choose(['modern', 'cartoon', 'double']),
    doorPosition: choose(['left', 'center', 'right']),
    doorWidth: sampleRange(1.1, 1.8, 0.1),
    doorHeight: sampleRange(1.8, 2.1, 0.1),
    hasAwning: random() > 0.35,
    hasSteps: true,
    balconyType: choose(['none', 'front', 'side', 'wrap']),
    railingType: choose(['glass', 'bars', 'solid']),
    balconyDepth: sampleRange(0.8, 1.3, 0.1),
    wallTexture: choose(['stucco', 'brick', 'concrete', 'wood']),
    textureStrength: 0.85,
    glassOpacity: 0.42,
    colors: { ...palette.colors }
  };
}
