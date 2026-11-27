import * as Three from 'three';
import type { ArchitectureOptions } from '../model/architecture';
import { createPlacedGroup, placeBeam, placeBox } from './architectural-parts';
import type { BuildingContext, FloorPlacement } from './parts';
import { getExternalStairLanding, getExternalStairSide } from './wall-layout';

export function buildPorch(context: BuildingContext, commercial: boolean) {
  const { width, depth, foundationHeight, floorHeight } = context.parameters;
  const porchWidth = commercial ? width + 0.26 : width * 0.92;
  const porchDepth = 1.85;
  const roofY = foundationHeight + floorHeight - 0.25;
  const porch = createPlacedGroup(context, [0, 0, depth / 2]);
  const { woodAccent, pavement, roof, frame, white } = porch.materials;
  placeBox(porch, 'PorchPlatform', pavement, [porchWidth, foundationHeight + 0.07, porchDepth],
    [0, (foundationHeight + 0.07) / 2, porchDepth / 2]);
  placeBox(porch, 'PorchDeck', woodAccent, [porchWidth, 0.045, porchDepth], [0, foundationHeight + 0.06, porchDepth / 2]);
  placeBox(porch, 'PorchRoof', roof, [porchWidth + 0.35, 0.15, porchDepth + 0.27],
    [0, roofY, porchDepth / 2], [0.1, 0, 0]);
  placeBox(porch, 'PorchFrontBeam', frame, [porchWidth + 0.18, 0.14, 0.21], [0, roofY - 0.16, porchDepth - 0.13]);

  const columnPositions = porchWidth > 6.8 ? [-0.46, -0.26, 0.26, 0.46] : [-0.45, 0.45];
  for (const position of columnPositions) {
    const centerX = porchWidth * position;
    const columnHeight = roofY - foundationHeight - 0.2;
    placeBox(porch, 'PorchColumn', white, [0.17, columnHeight, 0.17],
      [centerX, foundationHeight + columnHeight / 2, porchDepth - 0.15]);
    for (const level of [foundationHeight + 0.09, roofY - 0.25]) {
      placeBox(porch, 'PorchColumnCap', white, [0.25, 0.12, 0.25], [centerX, level, porchDepth - 0.15]);
    }
  }
  const stepCount = Math.max(1, Math.ceil(foundationHeight / 0.19));
  for (let index = 0; index < stepCount; index++) {
    const height = foundationHeight * (stepCount - index) / stepCount;
    placeBox(porch, 'PorchStep', pavement, [porchWidth * (commercial ? 0.85 : 0.42), height, 0.31],
      [0, height / 2, porchDepth + 0.31 * (index + 0.5)]);
  }
}

export function buildExternalStair(context: BuildingContext, floor: FloorPlacement, architecture: ArchitectureOptions) {
  const { parameters, materials } = context;
  const side = getExternalStairSide(architecture);
  const sign = side === 'right' ? 1 : -1;
  const usesSideBalcony = side === 'right' && (!floor.isSetback || floor.offsetZ > 0)
    && ['side', 'wrap'].includes(parameters.balconyType);
  const stairWidth = 0.92;
  const landingDepth = 1.18;
  const sideDistance = Math.max(parameters.width, floor.width) / 2 + (usesSideBalcony ? parameters.balconyDepth : 0.22);
  const centerX = sign * (sideDistance + stairWidth / 2);
  const wallCenter = getExternalStairLanding(floor, parameters.floorHeight, side);
  const landingZ = floor.offsetZ + wallCenter * -sign;
  const rise = floor.baseY + (usesSideBalcony ? 0.2 : 0.08);
  const stepCount = Math.ceil(rise / 0.19);
  const treadDepth = 0.225;

  placeBox(context, 'ExternalStairTopLanding', materials.metal, [stairWidth, 0.1, landingDepth], [centerX, rise - 0.05, landingZ]);
  const outerX = centerX + sign * stairWidth / 2;
  const wallX = sign * floor.width / 2;
  placeBox(context, 'ExternalStairBridge', materials.darkMetal, [Math.abs(outerX - wallX), 0.09, landingDepth],
    [(outerX + wallX) / 2, rise - 0.07, landingZ]);
  placeBox(context, 'ExternalStairPost', materials.frame, [0.11, rise, 0.11], [outerX - sign * 0.07, rise / 2, landingZ - 0.48]);
  const upperZ = landingZ + landingDepth / 2;
  const lowerZ = upperZ + treadDepth * stepCount;
  const stairs = { centerX, stairWidth, rise, upperZ, lowerZ, stepCount, treadDepth };
  buildStairFlight(context, stairs);
  placeBeam(context, 'ExternalLandingRail', materials.darkMetal,
    [outerX, rise + 0.84, landingZ - 0.56], [outerX, rise + 0.84, upperZ], 0.052);
}

interface StairFlight {
  centerX: number;
  stairWidth: number;
  rise: number;
  upperZ: number;
  lowerZ: number;
  stepCount: number;
  treadDepth: number;
}

function buildStairFlight(context: BuildingContext, stair: StairFlight) {
  const { darkMetal, metal } = context.materials;
  const { centerX, stairWidth, rise, upperZ, lowerZ, stepCount, treadDepth } = stair;
  for (let index = 0; index < stepCount; index++) {
    placeBox(context, 'ExternalStairTread', metal, [stairWidth, 0.065, treadDepth + 0.038],
      [centerX, rise * (1 - index / stepCount) - 0.06, upperZ + (index + 0.5) * treadDepth]);
  }
  for (const side of [-1, 1]) {
    const edgeX = centerX + side * stairWidth / 2;
    placeBeam(context, 'ExternalStairStringer', darkMetal, [edgeX, rise - 0.1, upperZ], [edgeX, 0.05, lowerZ], 0.1);
    placeBeam(context, 'ExternalStairHandrail', darkMetal, [edgeX, rise + 0.84, upperZ], [edgeX, 0.84, lowerZ], 0.055);
    for (const position of [0, 0.25, 0.5, 0.75, 1]) {
      const level = rise * (1 - position);
      placeBox(context, 'ExternalStairBaluster', darkMetal, [0.043, 0.87, 0.043],
        [edgeX, level + 0.41, Three.MathUtils.lerp(upperZ, lowerZ, position)]);
    }
  }
}

export function buildPergola(context: BuildingContext, width: number, depth: number) {
  const { woodAccent, pavement, frame } = context.materials;
  const height = 2.15;
  placeBox(context, 'PergolaPlatform', pavement, [width + 0.18, 0.09, depth + 0.18], [0, 0.045, 0]);
  for (const side of [-1, 1]) {
    const postX = side * (width / 2 - 0.14);
    for (const end of [-1, 1]) {
      const postZ = end * (depth / 2 - 0.12);
      placeBox(context, 'PergolaPost', woodAccent, [0.14, height, 0.14], [postX, height / 2, postZ]);
      placeBox(context, 'PergolaPostFoot', frame, [0.17, 0.12, 0.17], [postX, 0.12, postZ]);
    }
    placeBox(context, 'PergolaBeam', woodAccent, [0.15, 0.19, depth + 0.13], [postX, height - 0.025, 0]);
  }
  const rafterCount = Math.max(4, Math.ceil(depth / 0.26));
  for (let index = 0; index < rafterCount; index++) {
    const positionZ = depth * ((index + 0.5) / rafterCount - 0.5);
    placeBox(context, 'PergolaRafter', woodAccent, [width + 0.22, 0.13, 0.085], [0, height + 0.08, positionZ]);
  }
}
