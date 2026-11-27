import * as Three from 'three';
import { buildShutters } from './advanced-openings';
import { getArchitectureOptions } from '../model/architecture';
import type { ArchitectureOptions } from '../model/architecture';
import type { WallSide, WallOpening, WallOpenings } from './wall-layout';
import { createBeveledBox, createArchShapeGeometry } from './geometry';
import type { BuildingContext } from './parts';
import type { FloorPlacement } from './parts';
import { getLouverPlacement } from './placement';

export function buildFloorWindows(context: BuildingContext, floor: FloorPlacement, doorCenterX: number, openings: WallOpenings, hasLouvers: boolean) {
  const { parameters } = context;
  const { width, depth } = floor;
  const sideColumns = Math.max(1, Math.round(parameters.windowColumns * (depth / width)));
  const frontColumns = floor.isSetback ? Math.max(1, parameters.windowColumns - 1) : parameters.windowColumns;

  const walls: WallPlacement[] = [
    { side: 'front', length: width, columns: frontColumns, isFront: true, rotationY: 0, centerX: 0, centerZ: depth / 2 },
    { side: 'back', length: width, columns: frontColumns, isFront: false, rotationY: Math.PI, centerX: 0, centerZ: -depth / 2 },
    { side: 'right', length: depth, columns: sideColumns, isFront: false, rotationY: Math.PI / 2, centerX: width / 2, centerZ: 0 },
    { side: 'left', length: depth, columns: sideColumns, isFront: false, rotationY: -Math.PI / 2, centerX: -width / 2, centerZ: 0 },
  ];
  const architecture = getArchitectureOptions(parameters.architecture);
  for (const wall of walls) {
    const reserved = openings[wall.side];
    if (!reserved.some(opening => opening.kind === 'shop')) {
      buildWallWindows(context, floor, doorCenterX, wall, reserved, architecture.shutters, hasLouvers);
    }
  }
}

interface WallPlacement {
  side: WallSide;
  length: number;
  columns: number;
  isFront: boolean;
  rotationY: number;
  centerX: number;
  centerZ: number;
}

function buildWallWindows(context: BuildingContext, floor: FloorPlacement, doorCenterX: number, wall: WallPlacement, openings: readonly WallOpening[], shutters: ArchitectureOptions['shutters'], hasLouvers: boolean) {
  const { parameters } = context;
  const { length, columns, isFront } = wall;
  const isGroundEntrance = floor.index === 0 && isFront;
  const height = Math.min(parameters.windowHeight, parameters.floorHeight - 0.48);
  const centerY = floor.baseY + parameters.floorHeight * 0.54;
  if (columns <= 0) return;

  if (parameters.windowType === 'panoramic' && !isGroundEntrance && !openings.length && shutters === 'none') {
    const stripWidth = Math.min(length - 0.75, Math.max(parameters.windowWidth * columns * 0.72, length * 0.72));
    if (stripWidth > 0.85) {
      const wallGroup = createWallGroup(context.buildingGroup, wall, centerY);
      buildSingleWindow(context, wallGroup, { centerX: 0, width: stripWidth, height, subdivisions: columns, allowFlowerBox: isFront });
      return;
    }
  }

  const usableWidth = length - 0.8;
  const slotWidth = usableWidth / columns;
  const width = Math.min(parameters.windowWidth, (slotWidth - 0.26) / (shutters === 'open' ? 1.5 : 1));
  if (width < 0.35) return;

  const louvers = hasLouvers && isFront ? getLouverPlacement(floor.width, doorCenterX) : null;
  for (let columnIndex = 0; columnIndex < columns; columnIndex++) {
    const centerX = -usableWidth / 2 + slotWidth * (columnIndex + 0.5);
    // A abertura só cabe quando o vão inteiro fica fora da porta e do painel.
    if (isGroundEntrance && Math.abs(centerX - doorCenterX) < parameters.doorWidth / 2 + 0.42 + width / 2) continue;
    if (louvers && Math.abs(centerX - louvers.centerX) < louvers.panelWidth / 2 + width / 2 + 0.08) continue;
    const halfWidth = width * (shutters === 'open' ? 0.94 : 0.5);
    if (openings.some(opening => centerX + halfWidth + 0.11 > opening.left && centerX - halfWidth - 0.11 < opening.right)) continue;
    const wallGroup = createWallGroup(context.buildingGroup, wall, centerY);
    buildSingleWindow(context, wallGroup, { centerX, width, height, subdivisions: 1, allowFlowerBox: isFront }, shutters);
  }
}

function createWallGroup(buildingGroup: Three.Group, wall: WallPlacement, centerY: number) {
  const wallGroup = new Three.Group();
  wallGroup.position.set(wall.centerX, centerY, wall.centerZ);
  wallGroup.rotation.y = wall.rotationY;
  buildingGroup.add(wallGroup);
  return wallGroup;
}

interface WindowPlacement {
  centerX: number;
  width: number;
  height: number;
  subdivisions: number;
  allowFlowerBox: boolean;
}

function buildSingleWindow(context: BuildingContext, parent: Three.Group, window: WindowPlacement, shutters: ArchitectureOptions['shutters'] = 'none') {
  const windowGroup = new Three.Group();
  windowGroup.position.set(window.centerX, 0, 0);
  parent.add(windowGroup);

  const { parameters } = context;
  const { width, height, subdivisions, allowFlowerBox } = window;
  const frameThickness = parameters.windowFrame;
  if (shutters !== 'none') buildShutters({ ...context, buildingGroup: windowGroup }, width, height, shutters);

  if (parameters.windowType === 'round') {
    buildRoundWindow(context, windowGroup, width, height, frameThickness);
    return;
  }

  if (parameters.windowType === 'arch') buildArchedWindow(context, windowGroup, width, height, frameThickness);
  else buildRectangularWindow(context, windowGroup, width, height, frameThickness, subdivisions);

  if (parameters.hasFlowerBoxes && allowFlowerBox && width < 2.2) {
    buildFlowerBox(context, windowGroup, width, height, frameThickness);
  }
}

function buildRoundWindow(context: BuildingContext, windowGroup: Three.Group, width: number, height: number, frameThickness: number) {
  const { addPart, materials } = context;
  const radius = Math.min(width, height) * 0.5;

  addPart(windowGroup, new Three.CylinderGeometry(radius * 0.98, radius * 0.98, 0.04, 16), materials.interiorBack, [0, 0, 0.025], [Math.PI / 2, 0, 0], 'WinRoundBack', false);

  addPart(windowGroup, new Three.TorusGeometry(radius + frameThickness * 0.4, frameThickness * 0.72, 8, 18), materials.frame, [0, 0, 0.085], [0, 0, 0], 'WinRoundFrame');

  addPart(windowGroup, new Three.CylinderGeometry(radius, radius, 0.02, 16), materials.glass, [0, 0, 0.1], [Math.PI / 2, 0, 0], 'WinRoundGlass', false);

  addPart(windowGroup, new Three.BoxGeometry(radius * 1.95, frameThickness * 0.55, 0.035), materials.frame, [0, 0, 0.115], [0, 0, 0], 'WinCrossH', false);
  addPart(windowGroup, new Three.BoxGeometry(frameThickness * 0.55, radius * 1.95, 0.035), materials.frame, [0, 0, 0.115], [0, 0, 0], 'WinCrossV', false);
}

function buildArchedWindow(context: BuildingContext, windowGroup: Three.Group, width: number, height: number, frameThickness: number) {
  const { addPart, materials, parameters } = context;
  const depth = 0.16;
  addPart(windowGroup, createArchShapeGeometry(width + frameThickness * 2, height + frameThickness * 2, depth), materials.frame, [0, 0, depth * 0.32], [0, 0, 0], 'WinArchFrame');

  addPart(windowGroup, createArchShapeGeometry(width, height, 0.03), materials.interiorBack, [0, 0, 0.045], [0, 0, 0], 'WinArchBack', false);
  if (parameters.hasCurtains) {

    const curtainWidth = width * 0.22;
    addPart(windowGroup, new Three.BoxGeometry(curtainWidth, height * 0.62, 0.03), materials.curtain, [-width / 2 + curtainWidth / 2 + 0.02, -height * 0.14, 0.072], [0, 0, 0], 'ArchCurtainL', false);
    addPart(windowGroup, new Three.BoxGeometry(curtainWidth, height * 0.62, 0.03), materials.curtain, [width / 2 - curtainWidth / 2 - 0.02, -height * 0.14, 0.072], [0, 0, 0], 'ArchCurtainR', false);
  }

  addPart(windowGroup, createArchShapeGeometry(width, height, 0.02), materials.glass, [0, 0, 0.11], [0, 0, 0], 'WinArchGlass', false);

  addPart(windowGroup, new Three.BoxGeometry(frameThickness * 0.55, height * 0.96, 0.04), materials.frame, [0, 0, 0.12], [0, 0, 0], 'WinArchBar', false);

  addPart(windowGroup, createBeveledBox(width + frameThickness * 2 + 0.16, frameThickness * 1.15, 0.26, 0.015), materials.accent, [0, -height / 2 - frameThickness, 0.09], [0, 0, 0], 'WinSill', false);
}

function buildRectangularWindow(context: BuildingContext, windowGroup: Three.Group, width: number, height: number, frameThickness: number, subdivisions: number) {
  const { addPart, materials, parameters } = context;
  const depth = 0.16;
  addPart(windowGroup, createBeveledBox(width + frameThickness * 2, frameThickness, depth, 0.012), materials.frame, [0, height / 2 + frameThickness / 2, depth * 0.38], [0, 0, 0], 'WinFrameT');
  addPart(windowGroup, createBeveledBox(width + frameThickness * 2, frameThickness, depth, 0.012), materials.frame, [0, -height / 2 - frameThickness / 2, depth * 0.38], [0, 0, 0], 'WinFrameB');
  addPart(windowGroup, createBeveledBox(frameThickness, height, depth, 0.012), materials.frame, [-width / 2 - frameThickness / 2, 0, depth * 0.38], [0, 0, 0], 'WinFrameL');
  addPart(windowGroup, createBeveledBox(frameThickness, height, depth, 0.012), materials.frame, [width / 2 + frameThickness / 2, 0, depth * 0.38], [0, 0, 0], 'WinFrameR');

  addPart(windowGroup, new Three.BoxGeometry(width, height, 0.03), materials.interiorBack, [0, 0, 0.025], [0, 0, 0], 'WinInteriorBack', false);

  if (parameters.hasCurtains) {
    const drapeWidth = Math.min(0.28, width * 0.22);

    addPart(windowGroup, createBeveledBox(drapeWidth, height * 0.96, 0.035, 0.008), materials.curtain, [-width / 2 + drapeWidth / 2 + 0.01, 0, 0.055], [0, 0, 0], 'CurtainL', false);
    addPart(windowGroup, createBeveledBox(drapeWidth, height * 0.96, 0.035, 0.008), materials.curtain, [width / 2 - drapeWidth / 2 - 0.01, 0, 0.055], [0, 0, 0], 'CurtainR', false);

    addPart(windowGroup, new Three.BoxGeometry(width * 0.96, height * 0.14, 0.03), materials.curtain, [0, height / 2 - height * 0.07, 0.055], [0, 0, 0], 'BlindTop', false);
  }

  addPart(windowGroup, new Three.BoxGeometry(width, height, 0.02), materials.glass, [0, 0, 0.095], [0, 0, 0], 'WinGlass', false);

  addPart(windowGroup, createBeveledBox(width + frameThickness * 2 + 0.18, frameThickness * 1.15, 0.26, 0.015), materials.accent, [0, -height / 2 - frameThickness, 0.095], [0, 0, 0], 'WinSill', false);

  if (parameters.windowType === 'grid') {
    addPart(windowGroup, new Three.BoxGeometry(frameThickness * 0.55, height, 0.04), materials.frame, [0, 0, 0.11], [0, 0, 0], 'WinGridV', false);
    addPart(windowGroup, new Three.BoxGeometry(width, frameThickness * 0.55, 0.04), materials.frame, [0, 0, 0.11], [0, 0, 0], 'WinGridH', false);
  } else if (parameters.windowType === 'panoramic' && subdivisions > 1) {
    for (let divisionIndex = 1; divisionIndex < subdivisions; divisionIndex++) {
      const mullionX = -width / 2 + (width / subdivisions) * divisionIndex;
      addPart(windowGroup, createBeveledBox(frameThickness * 0.65, height, 0.06, 0.008), materials.frame, [mullionX, 0, 0.105], [0, 0, 0], 'WinMullion', false);
    }
  } else if (parameters.windowType === 'modern' && width > 0.85) {

    addPart(windowGroup, new Three.BoxGeometry(frameThickness * 0.5, height, 0.045), materials.frame, [width * 0.16, 0, 0.105], [0, 0, 0], 'WinModBar', false);
  }
}

function buildFlowerBox(context: BuildingContext, windowGroup: Three.Group, width: number, height: number, frameThickness: number) {
  const { addPart, materials } = context;
  const boxWidth = width + 0.14;
  const boxY = -height / 2 - frameThickness - 0.16;
  addPart(windowGroup, createBeveledBox(boxWidth, 0.22, 0.28, 0.015), materials.woodAccent, [0, boxY, 0.18], [0, 0, 0], 'FlowerBox', false, 1.2);
  addPart(windowGroup, new Three.BoxGeometry(boxWidth - 0.06, 0.06, 0.22), materials.soil, [0, boxY + 0.09, 0.18], [0, 0, 0], 'FlowerSoil', false);
  const count = Math.max(2, Math.round(boxWidth / 0.3));
  for (let flowerIndex = 0; flowerIndex < count; flowerIndex++) {
    const flowerX = -boxWidth / 2 + 0.16 + ((boxWidth - 0.32) * flowerIndex) / Math.max(1, count - 1);
    addPart(windowGroup, new Three.IcosahedronGeometry(0.135, 0), flowerIndex % 2 === 0 ? materials.lightFoliage : materials.brightFoliage, [flowerX, boxY + 0.18, 0.19], [0.2, flowerIndex * 0.8, 0], 'FlowerBush', false);
    addPart(windowGroup, new Three.IcosahedronGeometry(0.055, 0), flowerIndex % 2 === 0 ? materials.pinkFlower : materials.yellowFlower, [flowerX, boxY + 0.27, 0.22], [0, 0, 0], 'FlowerDot', false);
  }
}
