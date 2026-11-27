import * as Three from 'three';
import { createBeveledBox } from './geometry';
import type { BuildingContext } from './parts';
import { getDoorCenterX } from './placement';

export function buildTerrain(context: BuildingContext) {
  const { parameters: { width, depth, basePadding, hasArchitecturalDetails, showFoliage } } = context;
  const lot = { width: width + basePadding * 2, depth: depth + basePadding * 2 };
  buildLot(context, lot);
  buildFrontPath(context, lot);
  if (hasArchitecturalDetails && basePadding >= 1.5) buildCornerPosts(context, lot);
  if (showFoliage) buildFoliage(context);
}

interface LotDimensions {
  width: number;
  depth: number;
}

function buildLot(context: BuildingContext, { width: lotWidth, depth: lotDepth }: LotDimensions) {
  const { addPart, materials, buildingGroup } = context;
  addPart(buildingGroup, createBeveledBox(lotWidth, 0.22, lotDepth, 0.04), materials.grass, [0, -0.11, 0], [0, 0, 0], 'TerrainGrass', true, 0.32);
  addPart(buildingGroup, createBeveledBox(lotWidth - 0.14, 0.19, lotDepth - 0.14, 0.03), materials.soil, [0, -0.3, 0], [0, 0, 0], 'TerrainEarth', false, 0.4);

  addPart(buildingGroup, createBeveledBox(lotWidth, 0.1, 0.52, 0.02), materials.pavement, [0, 0.02, lotDepth / 2 - 0.26], [0, 0, 0], 'FrontSidewalk', true, 0.65);
}

function buildFrontPath(context: BuildingContext, { depth: lotDepth }: LotDimensions) {
  const { addPart, materials, buildingGroup, parameters } = context;
  const doorCenterX = getDoorCenterX(parameters.width, parameters.doorWidth, parameters.doorPosition);
  const pathStartZ = parameters.depth / 2 + 0.55;
  const pathEndZ = lotDepth / 2 - 0.58;
  const pathLength = Math.max(0.4, pathEndZ - pathStartZ);
  const stoneCount = Math.max(2, Math.round(pathLength / 0.55));
  const stoneWidth = Math.max(1.05, parameters.doorWidth * 0.9);
  for (let stoneIndex = 0; stoneIndex < stoneCount; stoneIndex++) {
    const stoneZ = pathStartZ + ((stoneIndex + 0.5) / stoneCount) * pathLength;
    addPart(buildingGroup, createBeveledBox(stoneWidth, 0.055, 0.4, 0.015), materials.pavement, [doorCenterX, 0.025, stoneZ], [0, 0, 0], `StepStone_${stoneIndex}`, false, 0.9);
  }

  if (parameters.hasArchitecturalDetails) {
    [-1, 1].forEach((side) => {
      const lightX = doorCenterX + side * (stoneWidth / 2 + 0.28);
      const lightZ = lotDepth / 2 - 0.72;
      addPart(buildingGroup, new Three.CylinderGeometry(0.055, 0.065, 0.42, 8), materials.darkMetal, [lightX, 0.21, lightZ], [0, 0, 0], 'BollardPost', false);
      addPart(buildingGroup, new Three.CylinderGeometry(0.05, 0.05, 0.11, 8), materials.warmBulb, [lightX, 0.45, lightZ], [0, 0, 0], 'BollardGlow', false);
      addPart(buildingGroup, new Three.CylinderGeometry(0.065, 0.065, 0.04, 8), materials.darkMetal, [lightX, 0.52, lightZ], [0, 0, 0], 'BollardCap', false);
    });
  }
}

function buildCornerPosts(context: BuildingContext, { width: lotWidth, depth: lotDepth }: LotDimensions) {
  const { addPart, materials, buildingGroup } = context;
  const postZ = lotDepth / 2 - 0.65;
  [-lotWidth / 2 + 0.3, lotWidth / 2 - 0.3].forEach((postX, decorationIndex) => {
    addPart(buildingGroup, createBeveledBox(0.24, 0.55, 0.24, 0.02), materials.accent, [postX, 0.275, postZ], [0, 0, 0], `CornerPost_${decorationIndex}`);
    addPart(buildingGroup, createBeveledBox(0.3, 0.07, 0.3, 0.015), materials.frame, [postX, 0.58, postZ], [0, 0, 0], `CornerCap_${decorationIndex}`, false);
  });
}

function buildFoliage(context: BuildingContext) {
  const { addPart, materials, buildingGroup, parameters: { width, depth, basePadding: padding } } = context;
  const treeSpots = [
    { x: -width / 2 - padding * 0.52, z: depth / 2 + padding * 0.34, type: 'pine', scale: 1.05 },
    { x: width / 2 + padding * 0.52, z: -depth / 2 - padding * 0.36, type: 'oak', scale: 1.15 },
    { x: -width / 2 - padding * 0.48, z: -depth / 2 - padding * 0.35, type: 'bush', scale: 0.95 },
    { x: width / 2 + padding * 0.48, z: depth / 2 + padding * 0.36, type: 'bush', scale: 1.0 },
  ];

  treeSpots.forEach((spot, decorationIndex) => {
    const plantGroup = new Three.Group();
    plantGroup.position.set(spot.x, 0, spot.z);
    plantGroup.scale.setScalar(spot.scale);
    buildingGroup.add(plantGroup);

    if (spot.type === 'pine') {

      addPart(plantGroup, new Three.CylinderGeometry(0.11, 0.2, 0.85, 7), materials.trunk, [0, 0.425, 0], [0, 0, 0.04], `Trunk_${decorationIndex}`, true, 1.0);
      addPart(plantGroup, new Three.ConeGeometry(0.92, 1.25, 7), materials.darkFoliage, [0, 1.25, 0], [0, 0.3, 0], `Pine1_${decorationIndex}`);
      addPart(plantGroup, new Three.ConeGeometry(0.74, 1.15, 7), materials.lightFoliage, [0.02, 1.88, 0], [0, 0.85, 0], `Pine2_${decorationIndex}`);
      addPart(plantGroup, new Three.ConeGeometry(0.54, 0.98, 7), materials.lightFoliage, [0.03, 2.45, 0], [0, 1.35, 0], `Pine3_${decorationIndex}`);
      addPart(plantGroup, new Three.ConeGeometry(0.32, 0.72, 7), materials.brightFoliage, [0.03, 2.95, 0], [0, 0.1, 0], `Pine4_${decorationIndex}`);

      addPart(plantGroup, new Three.DodecahedronGeometry(0.18, 0), materials.pavement, [0.42, 0.09, 0.3], [0.4, 0.2, 0], `Rock_${decorationIndex}`, false);
    } else if (spot.type === 'oak') {

      addPart(plantGroup, new Three.CylinderGeometry(0.13, 0.23, 1.2, 7), materials.trunk, [0, 0.6, 0], [0.04, 0, -0.05], `Trunk_${decorationIndex}`, true, 1.0);
      addPart(plantGroup, new Three.CylinderGeometry(0.06, 0.1, 0.58, 6), materials.trunk, [0.22, 1.05, 0.08], [0.1, 0, -0.62], `Branch_${decorationIndex}`, false);
      addPart(plantGroup, new Three.IcosahedronGeometry(0.76, 1), materials.lightFoliage, [0, 1.72, 0], [0.2, 0.5, 0], `Crown1_${decorationIndex}`);
      addPart(plantGroup, new Three.IcosahedronGeometry(0.56, 1), materials.darkFoliage, [0.48, 1.48, 0.22], [0.6, 0.1, 0], `Crown2_${decorationIndex}`);
      addPart(plantGroup, new Three.IcosahedronGeometry(0.52, 1), materials.brightFoliage, [-0.42, 1.56, -0.18], [0.1, 0.8, 0], `Crown3_${decorationIndex}`);
      addPart(plantGroup, new Three.IcosahedronGeometry(0.42, 1), materials.brightFoliage, [0.12, 2.15, -0.1], [0.3, 0.4, 0], `Crown4_${decorationIndex}`);
    } else {

      addPart(plantGroup, new Three.IcosahedronGeometry(0.44, 1), materials.lightFoliage, [0, 0.3, 0], [0.3, decorationIndex, 0], `Bush1_${decorationIndex}`);
      addPart(plantGroup, new Three.IcosahedronGeometry(0.34, 1), materials.darkFoliage, [0.36, 0.22, 0.18], [0.1, 0.4, 0], `Bush2_${decorationIndex}`);
      addPart(plantGroup, new Three.IcosahedronGeometry(0.28, 1), materials.brightFoliage, [-0.3, 0.2, 0.22], [0.5, 0.9, 0], `Bush3_${decorationIndex}`);
      addPart(plantGroup, new Three.IcosahedronGeometry(0.08, 0), materials.pinkFlower, [0.14, 0.62, 0.22], [0, 0, 0], `FlowerA_${decorationIndex}`, false);
      addPart(plantGroup, new Three.IcosahedronGeometry(0.075, 0), materials.yellowFlower, [-0.22, 0.44, 0.34], [0, 0, 0], `FlowerB_${decorationIndex}`, false);
    }
  });
}
