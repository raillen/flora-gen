import * as Three from 'three';
import { cantileverDepths, getArchitectureOptions } from '../model/architecture';
import type { ArchitectureOptions } from '../model/architecture';
import { buildFloorEnvelope } from './advanced-openings';
import { createPlacedGroup, placeBox } from './architectural-parts';
import { buildAnnex, getAnnexDimensions } from './annex';
import { buildExternalStair, buildPergola, buildPorch } from './exterior-structures';
import { getFloorOpenings } from './wall-layout';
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
  const architecture = getArchitectureOptions(parameters.architecture);
  const { width, doorWidth, doorPosition, floorHeight } = parameters;
  const doorCenterX = getDoorCenterX(width, doorWidth, doorPosition);

  if (parameters.showBase) buildTerrain(context, architecture);
  buildFoundation(context);

  let topFloor = getFloorPlacement(parameters, 0, architecture);
  for (let index = 0; index < parameters.floors; index++) {
    const floor = getFloorPlacement(parameters, index, architecture);
    buildFloor(context, floor, doorCenterX, architecture);
    topFloor = floor;
  }
  const topY = topFloor.baseY + (parameters.floors > 0 ? floorHeight : 0);
  const roofWall = getFloorWall(context, topFloor.index);
  const roofContext = placeRoofContext({ ...context, materials: { ...context.materials, wall: roofWall } }, topFloor.offsetZ);
  buildRoof(roofContext, topFloor.width, topFloor.depth, topY, architecture);
  if (parameters.hasArchitecturalDetails) buildDownspouts(context, topY);
  buildExteriorOptions(context, architecture);
}

function getFloorPlacement(parameters: BuildingParameters, index: number, architecture: ArchitectureOptions): FloorPlacement {
  const isSetback = parameters.topSetback && parameters.floors > 1 && index === parameters.floors - 1;
  const baseDepth = isSetback ? parameters.depth * 0.78 : parameters.depth;
  const projection = index === 1 ? cantileverDepths[architecture.cantilever] : 0;
  const extension = projection > 0 ? projection + (parameters.depth - baseDepth) / 2 : 0;
  return {
    index,
    width: isSetback ? parameters.width * 0.78 : parameters.width,
    depth: baseDepth + extension,
    baseY: parameters.foundationHeight + index * parameters.floorHeight,
    isSetback,
    offsetZ: extension / 2,
  };
}

function placeRoofContext(context: BuildingContext, offsetZ: number) {
  if (!offsetZ) return context;
  const roof = createPlacedGroup(context, [0, 0, offsetZ]);
  const smokeGroup = new Three.Group();
  smokeGroup.position.z = offsetZ;
  context.smokeGroup.add(smokeGroup);
  return { ...roof, smokeGroup };
}

function buildExteriorOptions(context: BuildingContext, architecture: ArchitectureOptions) {
  const { parameters } = context;
  if (architecture.annexSide !== 'none') {
    buildAnnex(context, architecture);
    if (architecture.pergola === 'terrace' && architecture.hasAnnexTerrace) {
      const annex = getAnnexDimensions(parameters, architecture);
      const terrace = createPlacedGroup(context, [annex.centerX, annex.height + 0.04, annex.frontZ - annex.depth / 2]);
      buildPergola(terrace, annex.width * 0.74, Math.min(2.45, annex.depth * 0.71));
    }
  }
  if (architecture.hasPorch) buildPorch(context, architecture.hasCommercialGroundFloor);
  if (architecture.hasExternalStair && parameters.floors > 1) {
    buildExternalStair(context, getFloorPlacement(parameters, 1, architecture), architecture);
  }
  if (architecture.pergola === 'yard') {
    const yard = createPlacedGroup(context, [0, 0, -parameters.depth / 2 - 1.66]);
    buildPergola(yard, Math.min(3.35, parameters.width * 0.7), 2.28);
  }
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

function buildFloor(root: BuildingContext, floor: FloorPlacement, doorCenterX: number, architecture: ArchitectureOptions) {
  const { parameters } = root;
  const { index, depth, baseY, isSetback, offsetZ } = floor;
  const context = offsetZ ? createPlacedGroup(root, [0, 0, offsetZ]) : root;
  const wallMaterial = getFloorWall(context, index);
  const openings = getFloorOpenings(parameters, floor, architecture, doorCenterX);
  const isCommercial = openings.front.some(opening => opening.kind === 'shop');
  const hasCornerGlazing = openings.front.some(opening => opening.kind === 'corner');

  buildFloorEnvelope(context, floor, wallMaterial, openings, architecture);
  if (offsetZ) buildCantileverSoffit(context, floor, cantileverDepths[architecture.cantilever]);
  if (parameters.hasFloorTrim) buildFloorTrim(context, floor);
  if (parameters.hasCornerPillars) buildCornerPillars(context, floor, isCommercial, hasCornerGlazing);
  const hasLouvers = parameters.hasLouvers && !isSetback && !openings.front.some(opening => opening.kind !== 'entrance');
  if (hasLouvers) buildFacadeLouvers(context, floor, doorCenterX);
  if (isSetback) buildPenthouseDeck(root, baseY);
  if (index === 0 && !isCommercial) {
    const entrance = architecture.hasPorch
      ? { ...context, parameters: { ...parameters, hasAwning: false, hasSteps: false } }
      : context;
    buildDoor(entrance, doorCenterX, baseY, depth / 2);
  }
  if (parameters.balconyType !== 'none') {
    if (index >= 1 && (!isSetback || offsetZ > 0)) {
      const connectsToStair = architecture.hasExternalStair && index === 1 && architecture.annexSide !== 'right';
      buildBalcony(context, floor, connectsToStair);
    }
    else if (parameters.floors === 1 && index === 0 && !architecture.hasPorch && !isCommercial) buildGroundDeck(context);
  }
  buildFloorWindows(context, floor, doorCenterX, openings, hasLouvers);
}

function getFloorWall({ materials }: BuildingContext, index: number) {
  const zone = index === 0 ? materials.groundFloorWall : materials.upperFloorWall;
  return materials.floorWalls.get(index + 1) ?? zone ?? materials.wall;
}

function buildCantileverSoffit(context: BuildingContext, floor: FloorPlacement, projection: number) {
  const { accent, warmBulb } = context.materials;
  const centerZ = floor.depth / 2 - projection / 2;
  placeBox(context, 'CantileverSoffit', accent, [floor.width, 0.12, projection],
    [0, floor.baseY - 0.035, centerZ]);
  for (const position of [-0.27, 0, 0.27]) {
    placeBox(context, 'CantileverDownlight', warmBulb, [0.17, 0.04, 0.17],
      [floor.width * position, floor.baseY - 0.112, centerZ]);
  }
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

function buildCornerPillars(context: BuildingContext, floor: FloorPlacement, hasShopFront: boolean, hasCornerGlazing: boolean) {
  const { addPart, buildingGroup, materials, parameters: { floorHeight } } = context;
  const pillarSize = 0.26;
  const cornerX = floor.width / 2 - pillarSize / 2 + 0.05;
  const cornerZ = floor.depth / 2 - pillarSize / 2 + 0.05;
  const centerY = floor.baseY + floorHeight / 2;
  const pillar = createBeveledBox(pillarSize, floorHeight, pillarSize, 0.02);
  const corners = [[-cornerX, -cornerZ], [cornerX, -cornerZ], [-cornerX, cornerZ], [cornerX, cornerZ]] as const;
  corners.forEach(([positionX, positionZ], index) => {
    if (positionZ > 0 && (hasShopFront || (hasCornerGlazing && positionX > 0))) return;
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
