import type { ArchitectureOptions } from '../model/architecture';
import type { BuildingParameters } from '../model/parameters';
import type { FloorPlacement } from './parts';

export type WallSide = 'front' | 'back' | 'right' | 'left';
export type OpeningKind = 'entrance' | 'shop' | 'bay' | 'corner' | 'balcony' | 'stairs' | 'annex-terrace';

export interface WallCutout {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

export interface WallOpening extends WallCutout {
  kind: OpeningKind;
}

export type WallOpenings = Record<WallSide, WallOpening[]>;

export function getFloorWalls(floor: FloorPlacement) {
  const { width, depth } = floor;
  return {
    front: { length: width, centerX: 0, centerZ: depth / 2, rotationY: 0 },
    back: { length: width, centerX: 0, centerZ: -depth / 2, rotationY: Math.PI },
    right: { length: depth, centerX: width / 2, centerZ: 0, rotationY: Math.PI / 2 },
    left: { length: depth, centerX: -width / 2, centerZ: 0, rotationY: -Math.PI / 2 },
  } satisfies Record<WallSide, { length: number; centerX: number; centerZ: number; rotationY: number }>;
}

export function getExternalStairSide(architecture: ArchitectureOptions): 'left' | 'right' {
  return architecture.annexSide === 'right' ? 'left' : 'right';
}

export function getExternalStairLanding(floor: FloorPlacement, floorHeight: number, side: 'left' | 'right') {
  const centerZ = -Math.min(floor.depth * 0.31, floorHeight * 0.62);
  return side === 'right' ? -centerZ : centerZ;
}

export function getFloorOpenings(
  parameters: BuildingParameters,
  floor: FloorPlacement,
  architecture: ArchitectureOptions,
  doorCenterX: number,
): WallOpenings {
  const openings: WallOpenings = { front: [], back: [], right: [], left: [] };
  const { index, width } = floor;
  const { floorHeight } = parameters;
  const isCommercial = index === 0 && architecture.hasCommercialGroundFloor;
  const isUpperFloor = index > 0;
  const canAddBalconyDoor = isUpperFloor && architecture.balconyDoors !== 'none' && parameters.balconyType !== 'none';
  const needsOpenings = isCommercial || architecture.hasBayWindows || architecture.hasCornerWindows
    || canAddBalconyDoor || (index === 1 && (architecture.hasExternalStair || hasAnnexAccess(architecture, floor)));
  if (!needsOpenings) return openings;

  if (isCommercial) openings.front.push(centerOpening('shop', 0, width - 0.44, 0.015, floorHeight - 0.29));
  else if (index === 0) {
    openings.front.push(centerOpening('entrance', doorCenterX, Math.min(parameters.doorWidth, width - 0.8),
      0, Math.min(parameters.doorHeight, floorHeight - 0.22)));
  }

  const doorTop = Math.min(2.15, floorHeight - 0.24);
  if (canAddBalconyDoor) addBalconyOpenings(openings, parameters, floor, doorTop);
  if (index === 1) addSideAccessOpenings(openings, architecture, parameters, floor, doorTop);
  if (!isCommercial) addWindowOpenings(openings, architecture, floor, floorHeight, doorCenterX);
  return openings;
}

function hasAnnexAccess(architecture: ArchitectureOptions, floor: FloorPlacement) {
  return architecture.annexSide !== 'none' && architecture.hasAnnexTerrace && !floor.isSetback;
}

function addBalconyOpenings(openings: WallOpenings, parameters: BuildingParameters, floor: FloorPlacement, doorTop: number) {
  const { balconyType, balconyDepth } = parameters;
  const usesSetbackTerrace = floor.isSetback && floor.offsetZ === 0;
  if (usesSetbackTerrace || balconyType === 'front' || balconyType === 'wrap') {
    const center = usesSetbackTerrace || balconyType === 'front' ? 0 : floor.width * 0.125 + balconyDepth / 2;
    openings.front.push(centerOpening('balcony', center, Math.min(2.25, floor.width * 0.48), 0.08, doorTop));
  }
  if (!usesSetbackTerrace && (balconyType === 'side' || balconyType === 'wrap')) {
    const center = balconyType === 'wrap' ? -floor.depth * 0.15 : 0;
    openings.right.push(centerOpening('balcony', center, Math.min(2.1, floor.depth * 0.45), 0.08, doorTop));
  }
}

function addSideAccessOpenings(
  openings: WallOpenings,
  architecture: ArchitectureOptions,
  parameters: BuildingParameters,
  floor: FloorPlacement,
  doorTop: number,
) {
  const annexSide = architecture.annexSide;
  if (annexSide !== 'none' && hasAnnexAccess(architecture, floor)) {
    const center = annexSide === 'right' ? -floor.depth * 0.22 + floor.offsetZ : floor.depth * 0.22 - floor.offsetZ;
    tryAddOpening(openings[annexSide], centerOpening('annex-terrace', center, 0.96, 0.08, doorTop), floor.depth);
  }
  if (architecture.hasExternalStair) {
    const side = getExternalStairSide(architecture);
    const center = getExternalStairLanding(floor, parameters.floorHeight, side);
    const door = centerOpening('stairs', center, Math.min(1.02, floor.depth * 0.32), 0.08, doorTop);
    if (canPlaceOpening([], door, floor.depth)) {
      openings[side] = openings[side].filter(opening => canPlaceOpening([door], opening, floor.depth));
      openings[side].push(door);
    }
  }
}

function addWindowOpenings(
  openings: WallOpenings,
  architecture: ArchitectureOptions,
  { index, width, depth }: FloorPlacement,
  floorHeight: number,
  doorCenterX: number,
) {
  const bottom = floorHeight * 0.34;
  const top = floorHeight * 0.83;
  if (architecture.hasCornerWindows) {
    const front = { kind: 'corner', left: width / 2 - Math.min(1.4, width * 0.28), right: width / 2, bottom, top } as const;
    const side = { kind: 'corner', left: -depth / 2, right: -depth / 2 + Math.min(1.3, depth * 0.28), bottom, top } as const;
    if (canPlaceOpening(openings.front, front, width, 0) && canPlaceOpening(openings.right, side, depth, 0)) {
      openings.front.push(front);
      openings.right.push(side);
    }
  }
  if (architecture.hasBayWindows) {
    const preferredSide = index === 0 && doorCenterX < 0 ? 1 : -1;
    const bayWidth = Math.min(2.2, width * 0.35);
    for (const side of [preferredSide, -preferredSide]) {
      if (tryAddOpening(openings.front, centerOpening('bay', width * 0.25 * side, bayWidth, bottom, top), width)) break;
    }
  }
}

function centerOpening(kind: OpeningKind, center: number, width: number, bottom: number, top: number): WallOpening {
  return { kind, left: center - width / 2, right: center + width / 2, bottom, top };
}

function tryAddOpening(openings: WallOpening[], opening: WallOpening, length: number) {
  if (!canPlaceOpening(openings, opening, length)) return false;
  openings.push(opening);
  return true;
}

function canPlaceOpening(openings: WallOpening[], opening: WallOpening, length: number, edgeMargin = 0.1) {
  return opening.left >= -length / 2 + edgeMargin && opening.right <= length / 2 - edgeMargin
    && openings.every(existing => existing.right + 0.07 <= opening.left || opening.right + 0.07 <= existing.left);
}
