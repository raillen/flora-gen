import * as Three from 'three';
import type { BuildingParameters } from '../model/parameters';
import { buildBalcony, buildGroundDeck, buildPenthouseRailing } from './balconies';
import { buildDoor } from './doors';
import { buildDownspouts, buildFacadeLouvers } from './facade';
import { createBeveledBox } from './geometry';
import { createBuildingMaterials } from './materials';
import type { CreateMaterial } from './materials';
import { createPartWriter, isAssetMesh } from './parts';
import type { BuildingContext, FloorPlacement, SmokePuff } from './parts';
import { getDoorCenterX } from './placement';
import { buildRoof } from './roof';
import { buildTerrain } from './terrain';
import { buildFloorWindows } from './windows';

export function generateBuilding(
  parameters: BuildingParameters,
  isNight: boolean,
  createMaterial: CreateMaterial,
  outlineMaterial: Three.ShaderMaterial | null = null,
) {
  const buildingGroup = new Three.Group();
  const smokeGroup = new Three.Group();
  const smokePuffs: SmokePuff[] = [];
  buildingGroup.name = 'PolyCraft_Asset';

  const materials = createBuildingMaterials(parameters, isNight, createMaterial);
  const context = { parameters, materials, buildingGroup, smokeGroup, smokePuffs, addPart: createPartWriter(outlineMaterial) };
  try {
    assembleBuilding(context);
  } catch (error) {
    disposeBuildingGeometry(buildingGroup, smokeGroup);
    throw error;
  }
  return { buildingGroup, smokeGroup, smokePuffs };
}

function assembleBuilding(context: BuildingContext) {
  const { parameters } = context;
  const { width, depth, doorWidth, doorPosition, foundationHeight, floorHeight } = parameters;
  const doorCenterX = getDoorCenterX(width, doorWidth, doorPosition);

  if (parameters.showBase) buildTerrain(context);
  buildFoundation(context);

  let topFloor = { width, depth, baseY: foundationHeight - floorHeight };
  for (let index = 0; index < parameters.floors; index++) {
    const floor = getFloorPlacement(parameters, index);
    buildFloor(context, floor, doorCenterX);
    topFloor = floor;
  }
  const topY = topFloor.baseY + floorHeight;
  buildRoof(context, topFloor.width, topFloor.depth, topY);
  if (parameters.hasArchitecturalDetails) buildDownspouts(context, topY);
}

function getFloorPlacement(parameters: BuildingParameters, index: number): FloorPlacement {
  const isSetback = parameters.topSetback && parameters.floors > 1 && index === parameters.floors - 1;
  return {
    index,
    width: isSetback ? parameters.width * 0.78 : parameters.width,
    depth: isSetback ? parameters.depth * 0.78 : parameters.depth,
    baseY: parameters.foundationHeight + index * parameters.floorHeight,
    isSetback,
  };
}

function buildFoundation(context: BuildingContext) {
  const { addPart, buildingGroup, materials, parameters: { width, depth, foundationHeight } } = context;
  const foundation = createBeveledBox(width + 0.28, foundationHeight, depth + 0.28, 0.03);
  addPart(buildingGroup, foundation, materials.foundation, [0, foundationHeight / 2, 0], [0, 0, 0], 'Foundation', true, 0.65);
  addPart(
    buildingGroup, createBeveledBox(width + 0.34, 0.07, depth + 0.34, 0.02), materials.accent,
    [0, foundationHeight + 0.02, 0], [0, 0, 0], 'FoundationLedge', false,
  );
}

function buildFloor(context: BuildingContext, floor: FloorPlacement, doorCenterX: number) {
  const { addPart, buildingGroup, materials, parameters } = context;
  const { index, width, depth, baseY, isSetback } = floor;
  const floorHeight = parameters.floorHeight;
  const body = createBeveledBox(width, floorHeight, depth, 0.035);
  addPart(buildingGroup, body, materials.wall, [0, baseY + floorHeight / 2, 0], [0, 0, 0], `Floor_${index + 1}_Body`, true, 0.48);

  if (parameters.hasFloorTrim) buildFloorTrim(context, floor);
  if (parameters.hasCornerPillars) buildCornerPillars(context, floor);
  if (parameters.hasLouvers && !isSetback) buildFacadeLouvers(context, floor, doorCenterX);
  if (isSetback) buildPenthouseDeck(context, baseY);
  if (index === 0) buildDoor(context, doorCenterX, baseY, depth / 2);

  if (parameters.balconyType !== 'none') {
    if (index >= 1 && !isSetback) buildBalcony(context, floor);
    else if (parameters.floors === 1 && index === 0) buildGroundDeck(context);
  }
  buildFloorWindows(context, floor, doorCenterX);
}

function buildFloorTrim(context: BuildingContext, floor: FloorPlacement) {
  const { addPart, buildingGroup, materials, parameters: { floorHeight } } = context;
  const { index, width, depth, baseY } = floor;
  const trimHeight = 0.16;
  addPart(buildingGroup, createBeveledBox(width + 0.22, trimHeight, depth + 0.22, 0.025),
    materials.accent, [0, baseY + floorHeight - trimHeight / 2, 0], [0, 0, 0], `Floor_${index + 1}_Trim`);
  addPart(buildingGroup, createBeveledBox(width + 0.14, 0.05, depth + 0.14, 0.01),
    materials.frame, [0, baseY + floorHeight - trimHeight - 0.02, 0], [0, 0, 0], `Floor_${index + 1}_ShadowLine`, false);
}

function buildCornerPillars(context: BuildingContext, floor: FloorPlacement) {
  const { addPart, buildingGroup, materials, parameters: { floorHeight } } = context;
  const pillarSize = 0.26;
  const cornerX = floor.width / 2 - pillarSize / 2 + 0.05;
  const cornerZ = floor.depth / 2 - pillarSize / 2 + 0.05;
  const centerY = floor.baseY + floorHeight / 2;
  const pillar = createBeveledBox(pillarSize, floorHeight, pillarSize, 0.02);
  const corners = [[-cornerX, -cornerZ], [cornerX, -cornerZ], [-cornerX, cornerZ], [cornerX, cornerZ]] as const;
  corners.forEach(([positionX, positionZ], index) => {
    addPart(buildingGroup, pillar, materials.accent, [positionX, centerY, positionZ], [0, 0, 0], `Pillar_${floor.index}_${index}`);
  });
}

function buildPenthouseDeck(context: BuildingContext, baseY: number) {
  const { addPart, buildingGroup, materials, parameters: { width, depth } } = context;
  addPart(buildingGroup, createBeveledBox(width - 0.1, 0.06, depth - 0.1, 0.01),
    materials.woodAccent, [0, baseY + 0.03, 0], [0, 0, 0], 'PenthouseDeck', false, 0.8);
  buildPenthouseRailing(context, baseY + 0.04);
}

export function getBuildingStatistics(group: Three.Group) {
  let triangles = 0;
  let parts = 0;
  group.traverse(object => {
    if (!isAssetMesh(object)) return;
    parts++;
    const vertexCount = object.geometry.index?.count ?? object.geometry.getAttribute('position')?.count ?? 0;
    triangles += vertexCount / 3;
  });
  return { triangles: Math.round(triangles), parts };
}

export function disposeBuildingGeometry(...groups: Three.Group[]) {
  const geometries = new Set<Three.BufferGeometry>();
  for (const group of groups) {
    group.traverse(object => {
      if (object instanceof Three.Mesh) geometries.add(object.geometry);
    });
  }
  for (const geometry of geometries) geometry.dispose();
}
