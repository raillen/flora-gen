import * as Three from 'three';
import type { ArchitectureOptions } from '../model/architecture';
import { buildLetterSign, createPlacedGroup, placeBox } from './architectural-parts';
import { createBeveledBox } from './geometry';
import type { BuildingContext, FloorPlacement } from './parts';
import { getFloorWalls } from './wall-layout';
import type { WallCutout, WallOpening, WallOpenings, WallSide } from './wall-layout';

const wallThickness = 0.18;
const wallSides = ['front', 'back', 'right', 'left'] as const;

export function buildFloorEnvelope(
  context: BuildingContext,
  floor: FloorPlacement,
  material: Three.Material,
  openings: WallOpenings,
  architecture: ArchitectureOptions,
) {
  const { floorHeight } = context.parameters;
  const { width, depth, baseY, index } = floor;
  if (wallSides.every(side => openings[side].length === 0)) {
    const body = createBeveledBox(width, floorHeight, depth, 0.035);
    context.addPart(context.buildingGroup, body, material, [0, baseY + floorHeight / 2, 0], [0, 0, 0],
      `Floor_${index + 1}_Body`, true, 0.48);
    return;
  }

  placeBox(context, 'InteriorFloor', context.materials.woodAccent, [width, 0.08, depth], [0, baseY - 0.04, 0]);
  placeBox(context, 'InteriorCeiling', material, [width, 0.09, depth], [0, baseY + floorHeight - 0.045, 0]);

  const walls = getFloorWalls(floor);
  for (const side of wallSides) {
    const wall = walls[side];
    const face = createPlacedGroup(context, [wall.centerX, baseY, wall.centerZ], wall.rotationY);
    buildCutWall(face, material, wall.length, floorHeight, openings[side]);
    for (const opening of openings[side]) decorateOpening(face, opening, side, architecture);
  }
}

export function buildCutWall(
  context: BuildingContext,
  material: Three.Material,
  length: number,
  height: number,
  openings: readonly WallCutout[],
  name = 'WallPanel',
) {
  const addPanel = (left: number, right: number, bottom: number, top: number) => {
    if (right - left < 0.002 || top - bottom < 0.002) return;
    placeBox(context, name, material, [right - left, top - bottom, wallThickness],
      [(left + right) / 2, (bottom + top) / 2, -wallThickness / 2]);
  };

  let previousEdge = -length / 2;
  for (const opening of [...openings].sort((first, second) => first.left - second.left)) {
    addPanel(previousEdge, opening.left, 0, height);
    addPanel(opening.left, opening.right, 0, opening.bottom);
    addPanel(opening.left, opening.right, opening.top, height);
    previousEdge = opening.right;
  }
  addPanel(previousEdge, length / 2, 0, height);
}

function decorateOpening(context: BuildingContext, opening: WallOpening, side: WallSide, architecture: ArchitectureOptions) {
  const width = opening.right - opening.left;
  const height = opening.top - opening.bottom;
  const feature = createPlacedGroup(context, [(opening.left + opening.right) / 2, opening.bottom, 0]);
  switch (opening.kind) {
    case 'entrance': break;
    case 'shop': buildStorefront(feature, width, height); break;
    case 'bay': buildBayWindow(feature, width, height); break;
    case 'corner': buildCornerWindow(feature, width, height, side); break;
    case 'balcony': buildSlidingAccess(feature, width, height, architecture.balconyDoors === 'open', 'Balcony'); break;
    case 'stairs': buildSlidingAccess(feature, width, height, true, 'Stair'); break;
    case 'annex-terrace': buildSlidingAccess(feature, width, height, true, 'AnnexTerrace'); break;
  }
}

function buildSlidingAccess(context: BuildingContext, width: number, height: number, isOpen: boolean, name: string) {
  const { frame, glass, metal } = context.materials;
  const panelWidth = width / 2 - 0.08;
  const panelHeight = height - 0.13;
  for (const side of [-1, 1]) {
    placeBox(context, `${name}DoorJamb`, frame, [0.07, height, 0.14], [side * (width / 2 - 0.035), height / 2, 0.015]);
    placeBox(context, `${name}DoorTrack`, metal, [width, 0.055, 0.14], [0, side < 0 ? 0.03 : height - 0.03, 0.03]);
    const center = isOpen ? -width / 4 : side * width / 4;
    const track = side < 0 ? 0.035 : 0.085;
    placeBox(context, `${name}SlidingGlass`, glass, [panelWidth, panelHeight, 0.025],
      [center, height / 2, track]);
    for (const edge of [-1, 1]) {
      placeBox(context, `${name}SlidingStile`, frame, [0.032, panelHeight, 0.046], [center + edge * panelWidth / 2, height / 2, track]);
    }
    placeBox(context, `${name}DoorHandle`, metal, [0.032, 0.19, 0.05],
      [center + panelWidth * 0.37, height * 0.52, track + 0.03]);
  }
}

function buildBayWindow(context: BuildingContext, width: number, height: number) {
  const { frame, glass, metal } = context.materials;
  const projection = 0.42;
  const centralWidth = width * 0.64;
  const sideShift = (width - centralWidth) / 2;
  const flankLength = Math.hypot(projection, sideShift);
  const flankAngle = Math.atan2(projection, sideShift);

  placeBox(context, 'BayWindowGlass', glass, [centralWidth, height, 0.034], [0, height / 2, projection]);
  const perimeter = new Three.Shape();
  perimeter.moveTo(-width / 2, 0);
  perimeter.lineTo(-centralWidth / 2, projection);
  perimeter.lineTo(centralWidth / 2, projection);
  perimeter.lineTo(width / 2, 0);
  perimeter.closePath();

  for (const level of [0, height]) {
    const ledge = new Three.ExtrudeGeometry(perimeter, { depth: 0.072, bevelEnabled: false });
    ledge.rotateX(Math.PI / 2);
    context.addPart(context.buildingGroup, ledge, metal, [0, level + 0.036, 0], [0, 0, 0], 'BayWindowLedge');
  }
  for (const side of [-1, 1]) {
    const flankX = side * (width + centralWidth) / 4;
    placeBox(context, 'BayWindowAngledGlass', glass, [flankLength, height, 0.034],
      [flankX, height / 2, projection / 2], [0, side * flankAngle, 0]);
    for (const [edgeX, edgeZ] of [[width / 2, 0], [centralWidth / 2, projection]] as const) {
      placeBox(context, 'BayWindowFrame', frame, [0.054, height, 0.055], [side * edgeX, height / 2, edgeZ]);
    }
  }
}

function buildCornerWindow(context: BuildingContext, width: number, height: number, side: WallSide) {
  const { frame, glass } = context.materials;
  // As duas chapas atravessam ligeiramente a linha da junta e dispensam um pilar no encontro.
  const cornerSign = side === 'front' ? 1 : -1;
  placeBox(context, 'CornerWindowGlass', glass, [width + 0.028, height - 0.07, 0.024],
    [cornerSign * 0.014, height / 2, 0.014]);
  placeBox(context, 'CornerWindowJamb', frame, [0.052, height, 0.085], [-cornerSign * (width / 2 - 0.022), height / 2, 0.015]);
  for (const level of [0.024, height - 0.024]) {
    placeBox(context, 'CornerWindowEdge', frame, [width + 0.018, 0.047, 0.064], [cornerSign * 0.009, level, 0.018]);
  }
}

function buildStorefront(context: BuildingContext, width: number, height: number) {
  const { frame, glass, metal, white, pavement, awningStripe } = context.materials;
  const panelCount = width > 5 ? 5 : 3;
  const panelWidth = width / panelCount;
  for (let index = 0; index < panelCount; index++) {
    const center = -width / 2 + panelWidth * (index + 0.5);
    if (index === Math.floor(panelCount / 2)) {
      buildSlidingAccess(createPlacedGroup(context, [center, 0, 0]), panelWidth, height, false, 'Shop');
    } else {
      placeBox(context, 'ShopDisplayGlass', glass, [panelWidth - 0.05, height - 0.14, 0.035], [center, height / 2, 0.024]);
      placeBox(context, 'ShopDisplayMullion', frame, [0.045, height, 0.1], [center - panelWidth / 2, height / 2, 0]);
      placeBox(context, 'ShopDisplayMullion', frame, [0.045, height, 0.1], [center + panelWidth / 2, height / 2, 0]);
    }
  }

  placeBox(context, 'ShopThreshold', pavement, [width + 0.22, 0.09, 0.65], [0, 0.025, 0.28]);
  if (context.parameters.foundationHeight > 0.12) {
    const rise = context.parameters.foundationHeight / 2;
    placeBox(context, 'ShopEntryStep', pavement, [width + 0.1, rise, 0.34], [0, -rise * 1.5, 0.68]);
  }
  placeBox(context, 'ShopFascia', frame, [width + 0.12, 0.32, 0.14], [0, height + 0.12, 0.05]);
  buildLetterSign(createPlacedGroup(context, [0, height + 0.12, 0.137]), 'ShopLetter', ['L', 'O', 'J', 'A'], white, 0.043);
  buildStripedAwning(context, width + 0.16, height - 0.025, awningStripe ?? metal, white);
}

function buildStripedAwning(context: BuildingContext, width: number, height: number, stripe: Three.Material, fabric: Three.Material) {
  const stripes = 13;
  const stripWidth = width / stripes;
  for (let index = 0; index < stripes; index++) {
    const material = index % 2 === 0 ? stripe : fabric;
    const center = (index + 0.5) * stripWidth - width / 2;
    placeBox(context, 'ShopAwningStripe', material, [stripWidth, 0.048, 0.99], [center, height - 0.13, 0.48], [0.28, 0, 0]);
    placeBox(context, 'ShopAwningValance', material, [stripWidth, 0.15, 0.033], [center, height - 0.34, 0.952]);
  }
}

export function buildShutters(context: BuildingContext, width: number, height: number, mode: ArchitectureOptions['shutters']) {
  const { woodAccent, darkMetal } = context.materials;
  const isClosed = mode === 'closed';
  const panelWidth = width / 2;
  for (const side of [-1, 1]) {
    const panel = createPlacedGroup(context, [side * (isClosed ? width / 4 : width * 0.7), 0, isClosed ? 0.21 : 0.28],
      isClosed ? 0 : side * 0.43);
    for (const edge of [-1, 1]) {
      placeBox(panel, 'ShutterStile', woodAccent, [0.047, height, 0.063], [edge * (panelWidth / 2 - 0.023), 0, 0]);
      placeBox(panel, 'ShutterRail', woodAccent, [panelWidth, 0.06, 0.064], [0, edge * (height / 2 - 0.03), 0]);
    }
    const slats = Math.max(4, Math.ceil(height / 0.12));
    for (let index = 0; index < slats; index++) {
      placeBox(panel, 'ShutterLouver', woodAccent, [panelWidth - 0.07, height / slats * 0.82, 0.055],
        [0, (index + 0.5) * height / slats - height / 2, 0], [0.4, 0, 0]);
    }
    placeBox(panel, 'ShutterHinge', darkMetal, [0.035, 0.11, 0.03], [side * panelWidth * 0.4, height / 4, 0.04]);
  }
}
