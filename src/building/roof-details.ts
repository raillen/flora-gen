import * as Three from 'three';
import type { ArchitectureOptions } from '../model/architecture';
import { buildLetterSign, createPlacedGroup, placeBeam, placeBox } from './architectural-parts';
import { buildPergola } from './exterior-structures';
import type { BuildingContext } from './parts';

export interface RoofDimensions {
  width: number;
  depth: number;
  roofBaseY: number;
  height: number;
  overhang: number;
}

export function buildRoofDetails(
  context: BuildingContext, roof: RoofDimensions, deckY: number, architecture: ArchitectureOptions,
) {
  const type = context.parameters.roofType;
  if (architecture.hasDormers && (type === 'gable' || type === 'hip')) {
    buildDormer(context, roof, type);
  }

  if (type === 'flat') {
    const annexTerrace = architecture.annexSide !== 'none' && architecture.hasAnnexTerrace;
    if (architecture.pergola === 'terrace' && !annexTerrace) {
      const pergola = createPlacedGroup(context, [0, deckY, -roof.depth * 0.16]);
      buildPergola(pergola, Math.min(3.35, roof.width * 0.57), Math.min(2.2, roof.depth * 0.49));
    }
  }
  if (architecture.hasWaterTank || architecture.hasElevatorTower || architecture.hasAntennas) {
    buildUrbanRoofDetails(context, roof, deckY, architecture);
  }
  if (architecture.hasNeonSign) buildRoofSign(context, roof);
}

function buildDormer(context: BuildingContext, roof: RoofDimensions, type: 'gable' | 'hip') {
  const { width, depth, roofBaseY, height, overhang } = roof;
  const isGabled = type === 'gable';
  const outerWidth = width + overhang * 2;
  const outerDepth = depth + overhang * 2;
  const surfaceX = isGabled
    ? Math.min(width * 0.38, width * 0.31 + overhang * 0.2)
    : Math.max(0, (width - depth) * 0.15);
  const surfaceZ = isGabled ? depth * 0.19 : outerDepth * 0.32;
  const slopeHeight = isGabled
    ? height * (1 - 2 * surfaceX / width) + 0.2
    : height * Math.min(1, Math.min(outerWidth - 2 * surfaceX, outerDepth - 2 * surfaceZ) / Math.min(outerWidth, outerDepth));
  const dormer = createPlacedGroup(context, [surfaceX, roofBaseY + slopeHeight - 0.23, surfaceZ], isGabled ? Math.PI / 2 : 0);
  const dormerWidth = Math.min(1.42, (isGabled ? depth : width) * 0.31);
  const dormerDepth = Math.min(1.12, (isGabled ? width : depth) * 0.27);
  const wallHeight = Math.min(1.18, Math.max(0.73, height * 0.57));
  buildDormerWalls(dormer, dormerWidth, dormerDepth, wallHeight);
  buildDormerRoof(dormer, dormerWidth, dormerDepth, wallHeight);
}

function buildDormerWalls(context: BuildingContext, width: number, depth: number, height: number) {
  const { wall, frame, glass } = context.materials;
  const windowWidth = width - 0.32;
  for (const side of [-1, 1]) {
    placeBox(context, 'DormerCheek', wall, [0.12, height + 0.15, depth + 0.15],
      [side * (width / 2 - 0.06), (height - 0.15) / 2, -depth * 0.18]);
    placeBox(context, 'DormerWindowJamb', frame, [0.11, height, 0.14],
      [side * windowWidth / 2, height / 2, depth * 0.3]);
  }
  for (const level of [0.11, height - 0.06]) {
    placeBox(context, 'DormerWindowFrame', frame, [width, 0.13, 0.18], [0, level, depth * 0.3]);
  }
  placeBox(context, 'DormerGlass', glass, [windowWidth, height - 0.24, 0.032], [0, height / 2, depth * 0.32]);
}

function buildDormerRoof(context: BuildingContext, width: number, depth: number, wallHeight: number) {
  const { roof, frame } = context.materials;
  const pitch = 0.37;
  const span = width * 0.62;
  for (const side of [-1, 1]) {
    placeBox(context, 'DormerSlopingRoof', roof, [span / Math.cos(pitch), 0.1, depth + 0.35],
      [side * span / 2, wallHeight + Math.tan(pitch) * span / 2, -depth * 0.09], [0, 0, -side * pitch]);
  }
  const triangle = new Three.Shape();
  triangle.moveTo(-width / 2, 0);
  triangle.lineTo(width / 2, 0);
  triangle.lineTo(0, Math.tan(pitch) * span);
  triangle.closePath();
  context.addPart(context.buildingGroup, new Three.ExtrudeGeometry(triangle, { depth: 0.09, bevelEnabled: false }),
    frame, [0, wallHeight - 0.018, depth * 0.28], [0, 0, 0], 'DormerGable');
}

function buildUrbanRoofDetails(context: BuildingContext, roof: RoofDimensions, deckY: number, architecture: ArchitectureOptions) {
  const towerX = roof.width * 0.31;
  const equipmentZ = -roof.depth * 0.3;
  const tower = architecture.hasElevatorTower ? mountRoofEquipment(context, roof, deckY, towerX, equipmentZ, 1.48) : null;
  if (tower) buildElevatorTower(tower);
  if (architecture.hasWaterTank) {
    const tankX = -roof.width * 0.30;
    const tankZ = roof.depth * (context.parameters.hasAirConditioningUnits ? 0.22 : -0.27);
    buildWaterTank(mountRoofEquipment(context, roof, deckY, tankX, tankZ, 1.22));
  }
  if (architecture.hasAntennas) {
    const mast = tower
      ? createPlacedGroup(tower, [0.2, 1.55, 0.06])
      : mountRoofEquipment(context, roof, deckY, roof.width * 0.28, roof.depth * 0.29, 0.43);
    buildAntennas(mast);
  }
}

function mountRoofEquipment(
  context: BuildingContext, roof: RoofDimensions, deckY: number, centerX: number, centerZ: number, size: number,
) {
  if (context.parameters.roofType === 'flat') return createPlacedGroup(context, [centerX, deckY, centerZ]);
  const halfSpan = size * 0.38;
  const feet = [
    [-halfSpan, -halfSpan], [-halfSpan, halfSpan], [halfSpan, -halfSpan], [halfSpan, halfSpan],
  ] as const;
  const surface = (offsetX: number, offsetZ: number) =>
    getRoofSurfaceY(context, roof, centerX + offsetX, centerZ + offsetZ);
  const deckTop = Math.max(surface(0, 0), ...feet.map(([x, z]) => surface(x, z))) + 0.16;
  const stand = createPlacedGroup(context, [centerX, deckTop, centerZ]);
  placeBox(stand, 'RoofEquipmentPlatform', context.materials.darkMetal, [size, 0.105, size], [0, -0.05, 0]);
  for (const [x, z] of feet) {
    const postHeight = deckTop - surface(x, z) + 0.12;
    placeBox(stand, 'RoofEquipmentSupport', context.materials.darkMetal, [0.08, postHeight, 0.08],
      [x, -postHeight / 2, z]);
  }
  return stand;
}

function getRoofSurfaceY(context: BuildingContext, roof: RoofDimensions, positionX: number, positionZ: number) {
  const { width, depth, height, overhang, roofBaseY } = roof;
  if (context.parameters.roofType === 'gable') {
    return roofBaseY + height * (1 - Math.min(1, 2 * Math.abs(positionX) / width)) + 0.18;
  }
  if (context.parameters.roofType === 'shed') {
    return roofBaseY + height * (positionZ / depth + 0.5) + 0.12;
  }
  const outerWidth = width + overhang * 2;
  const outerDepth = depth + overhang * 2;
  const slope = Math.min(outerWidth - 2 * Math.abs(positionX), outerDepth - 2 * Math.abs(positionZ));
  return roofBaseY + height * Three.MathUtils.clamp(slope / Math.min(outerWidth, outerDepth), 0, 1);
}

function buildElevatorTower(context: BuildingContext) {
  const { dark, accent, metal, frame } = context.materials;
  placeBox(context, 'ElevatorTower', accent, [1.28, 1.46, 1.18], [0, 0.73, 0]);
  placeBox(context, 'ElevatorTowerCap', frame, [1.4, 0.13, 1.3], [0, 1.49, 0]);
  placeBox(context, 'ElevatorAccessDoor', metal, [0.52, 0.96, 0.062], [0, 0.6, 0.616]);
  placeBox(context, 'ElevatorDoorPull', dark, [0.027, 0.18, 0.042], [0.2, 0.63, 0.66]);
  for (const height of [0.97, 1.09, 1.21]) {
    placeBox(context, 'ElevatorVent', dark, [0.035, 0.055, 0.47], [0.652, height, 0]);
  }
}

function buildWaterTank(context: BuildingContext) {
  const { materials, addPart, buildingGroup } = context;
  placeBox(context, 'WaterTankPlinth', materials.pavement, [1.13, 0.15, 1.13], [0, 0.075, 0]);
  addPart(buildingGroup, new Three.CylinderGeometry(0.52, 0.47, 0.86, 12), materials.solar,
    [0, 0.58, 0], [0, 0, 0], 'WaterTank');
  addPart(buildingGroup, new Three.CylinderGeometry(0.49, 0.545, 0.12, 12), materials.solar,
    [0, 1.05, 0], [0, 0, 0], 'WaterTankLid');
  for (const level of [0.28, 0.54, 0.8]) {
    addPart(buildingGroup, new Three.CylinderGeometry(0.526, 0.52, 0.046, 12), materials.darkMetal,
      [0, level, 0], [0, 0, 0], 'WaterTankBand');
  }
}

function buildAntennas(context: BuildingContext) {
  const { metal, darkMetal } = context.materials;
  placeBox(context, 'AntennaMount', darkMetal, [0.28, 0.09, 0.28], [0, 0.045, 0]);
  placeBeam(context, 'AntennaMast', metal, [0, 0, 0], [0, 1.65, 0], 0.045);
  placeBeam(context, 'AntennaBoom', metal, [-0.51, 1.39, 0], [0.51, 1.39, 0], 0.036);
  for (const position of [-0.43, -0.24, 0, 0.24, 0.43]) {
    const length = 0.32 + (position + 0.43) * 0.36;
    placeBeam(context, 'AntennaElement', metal, [position, 1.42, -length / 2], [position, 1.42, length / 2], 0.022);
  }
  placeBeam(context, 'AntennaWhip', darkMetal, [0.42, 0, -0.26], [0.42, 1.11, -0.26], 0.027);
}

function buildRoofSign(context: BuildingContext, roof: RoofDimensions) {
  const { frame, signLetter, white } = context.materials;
  const sign = createPlacedGroup(context,
    [0, roof.roofBaseY + 0.29, roof.depth / 2 + Math.max(0.12, roof.overhang * 0.34)]);
  const width = Math.min(1.65, roof.width * 0.45);
  placeBox(sign, 'NeonSignPanel', frame, [width, 0.42, 0.11], [0, 0, 0]);
  for (const side of [-1, 1]) {
    placeBox(sign, 'NeonSignSupport', frame, [0.07, 0.57, 0.13], [side * width * 0.42, -0.17, -0.03]);
  }
  buildLetterSign(createPlacedGroup(sign, [0, 0, 0.067]), 'NeonTube', ['N', 'E', 'O', 'N'], signLetter ?? white, width * 0.052);
}
