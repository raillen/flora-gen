import * as Three from 'three';
import { createBeveledBox } from './geometry';
import type { BuildingContext } from './parts';
import type { BuildingParameters } from '../model/parameters';
import type { Coordinates } from './geometry';
import type { FloorPlacement } from './parts';
import { getExternalStairLanding } from './wall-layout';

export function buildRailingSegment(
  context: BuildingContext,
  parent: Three.Group,
  length: number,
  height: number,
  railingType: BuildingParameters['railingType'],
  position: Coordinates,
  rotationY: number,
) {
  const { addPart, materials } = context;
  const railingGroup = new Three.Group();
  railingGroup.position.set(position[0], position[1], position[2]);
  railingGroup.rotation.y = rotationY;
  parent.add(railingGroup);

  if (railingType === 'solid') {
    addPart(railingGroup, createBeveledBox(length, height, 0.14, 0.018), materials.wall, [0, height / 2, 0], [0, 0, 0], 'RailingWall', true, 0.5);
    addPart(railingGroup, createBeveledBox(length + 0.05, 0.075, 0.19, 0.015), materials.accent, [0, height + 0.025, 0], [0, 0, 0], 'RailingCap', false);
  } else if (railingType === 'glass') {

    addPart(railingGroup, new Three.BoxGeometry(length - 0.08, height - 0.12, 0.032), materials.balconyGlass, [0, height / 2, 0], [0, 0, 0], 'RailingGlass', false);

    addPart(railingGroup, createBeveledBox(length + 0.04, 0.055, 0.075, 0.012), materials.frame, [0, height, 0], [0, 0, 0], 'Handrail', false);

    const postCount = Math.max(2, Math.ceil(length / 1.8) + 1);
    for (let railIndex = 0; railIndex < postCount; railIndex++) {
      const partX = -length / 2 + 0.04 + ((length - 0.08) * railIndex) / (postCount - 1);
      addPart(railingGroup, createBeveledBox(0.05, height, 0.05, 0.008), materials.darkMetal, [partX, height / 2, 0], [0, 0, 0], 'RailPost', false);

      addPart(railingGroup, new Three.BoxGeometry(0.09, 0.06, 0.065), materials.metal, [partX, 0.18, 0], [0, 0, 0], 'GlassClampB', false);
      addPart(railingGroup, new Three.BoxGeometry(0.09, 0.06, 0.065), materials.metal, [partX, height - 0.16, 0], [0, 0, 0], 'GlassClampT', false);
    }
  } else {

    addPart(railingGroup, createBeveledBox(length + 0.04, 0.055, 0.07, 0.012), materials.frame, [0, height, 0], [0, 0, 0], 'Handrail', false);
    addPart(railingGroup, new Three.BoxGeometry(length, 0.045, 0.045), materials.frame, [0, 0.1, 0], [0, 0, 0], 'BotRail', false);
    const count = Math.max(3, Math.floor(length / 0.24));
    for (let railIndex = 0; railIndex <= count; railIndex++) {
      const barX = -length / 2 + (length * railIndex) / count;
      addPart(railingGroup, new Three.BoxGeometry(0.032, height, 0.032), materials.darkMetal, [barX, height / 2, 0], [0, 0, 0], 'RailBar', false);
    }
  }
}

export function buildBalcony(context: BuildingContext, floor: FloorPlacement, connectsToStair = false) {
  const { parameters, materials, addPart, buildingGroup } = context;
  const { index: floorIndex, width, depth, baseY } = floor;
  const balconyDepth = parameters.balconyDepth;
  const slabHeight = 0.2;
  const railingHeight = 0.88;

  const makeBalconyWing = (wingWidth: number, wingDepth: number, position: Coordinates, rotationY: number, sideFlags: { left: boolean; right: boolean }) => {
    const wingGroup = new Three.Group();
    wingGroup.position.set(position[0], baseY, position[2]);
    wingGroup.rotation.y = rotationY;
    buildingGroup.add(wingGroup);

    addPart(wingGroup, createBeveledBox(wingWidth, slabHeight, wingDepth, 0.02), materials.accent, [0, slabHeight / 2, wingDepth / 2], [0, 0, 0], `BalconySlab_${floorIndex}`);
    addPart(wingGroup, new Three.BoxGeometry(wingWidth - 0.14, 0.03, wingDepth - 0.14), materials.woodAccent, [0, slabHeight + 0.012, wingDepth / 2], [0, 0, 0], `BalconyDeck_${floorIndex}`, false, 1.1);

    if (connectsToStair && rotationY === Math.PI / 2) {
      const landingCenter = getExternalStairLanding(floor, parameters.floorHeight, 'right') + position[2];
      const halfWidth = wingWidth / 2;
      const openingStart = Three.MathUtils.clamp(landingCenter - 0.59, -halfWidth, halfWidth);
      const openingEnd = Three.MathUtils.clamp(landingCenter + 0.59, -halfWidth, halfWidth);
      const segments = [[-halfWidth, openingStart], [openingEnd, halfWidth]] as const;
      for (const [start, end] of segments) {
        if (end - start <= 0.17) continue;
        buildRailingSegment(context, wingGroup, end - start, railingHeight, parameters.railingType,
          [(start + end) / 2, slabHeight, wingDepth - 0.06], 0);
      }
    } else {
      buildRailingSegment(context, wingGroup, wingWidth, railingHeight, parameters.railingType, [0, slabHeight, wingDepth - 0.06], 0);
    }
    if (sideFlags.left) {
      buildRailingSegment(context, wingGroup, wingDepth, railingHeight, parameters.railingType, [-wingWidth / 2 + 0.06, slabHeight, wingDepth / 2], Math.PI / 2);
    }
    if (sideFlags.right) {
      buildRailingSegment(context, wingGroup, wingDepth, railingHeight, parameters.railingType, [wingWidth / 2 - 0.06, slabHeight, wingDepth / 2], Math.PI / 2);
    }

    if (wingWidth > 1.8 && wingDepth >= 0.85) {
      const partX = -wingWidth / 2 + 0.32;
      const partZ = wingDepth - 0.32;
      addPart(wingGroup, new Three.CylinderGeometry(0.14, 0.1, 0.24, 8), materials.soil, [partX, slabHeight + 0.14, partZ], [0, 0, 0], 'BalconyPot', false);
      addPart(wingGroup, new Three.IcosahedronGeometry(0.18, 0), materials.lightFoliage, [partX, slabHeight + 0.36, partZ], [0.2, floorIndex, 0], 'BalconyPlant', false);
    }
  };

  if (parameters.balconyType === 'front') {
    const wingWidth = Math.min(width * 0.72, width - 0.6);
    makeBalconyWing(wingWidth, balconyDepth, [0, 0, depth / 2], 0, { left: true, right: true });
  } else if (parameters.balconyType === 'side') {
    const wingWidth = Math.min(depth * 0.68, depth - 0.6);
    makeBalconyWing(wingWidth, balconyDepth, [width / 2, 0, 0], Math.PI / 2, { left: true, right: true });
  } else if (parameters.balconyType === 'wrap') {
    const frontWidth = width * 0.75 + balconyDepth;
    const frontX = (width - width * 0.75) / 2 + balconyDepth / 2;
    makeBalconyWing(frontWidth, balconyDepth, [frontX, 0, depth / 2], 0, { left: true, right: true });
    const sideWidth = depth * 0.7;
    const sideZ = (depth - sideWidth) / 2;
    makeBalconyWing(sideWidth, balconyDepth, [width / 2, 0, sideZ], Math.PI / 2, { left: false, right: true });
  }
}

export function buildGroundDeck(context: BuildingContext) {
  const { parameters, materials, addPart, buildingGroup } = context;
  const { width, depth, foundationHeight } = parameters;
  const balconyDepth = parameters.balconyDepth;
  const deckWidth = width * 0.85;
  addPart(buildingGroup, createBeveledBox(deckWidth, foundationHeight * 0.85, balconyDepth, 0.02), materials.woodAccent, [0, foundationHeight * 0.425, depth / 2 + balconyDepth / 2], [0, 0, 0], 'GroundDeck', true, 0.9);
  buildRailingSegment(context, buildingGroup, balconyDepth, 0.78, parameters.railingType, [-deckWidth / 2 + 0.06, foundationHeight * 0.85, depth / 2 + balconyDepth / 2], Math.PI / 2);
  buildRailingSegment(context, buildingGroup, balconyDepth, 0.78, parameters.railingType, [deckWidth / 2 - 0.06, foundationHeight * 0.85, depth / 2 + balconyDepth / 2], Math.PI / 2);
}

export function buildPenthouseRailing(context: BuildingContext, baseY: number) {
  const { buildingGroup, parameters: { width, depth, railingType } } = context;
  const railingHeight = 0.78;
  buildRailingSegment(context, buildingGroup, width - 0.16, railingHeight, railingType, [0, baseY, depth / 2 - 0.08], 0);
  buildRailingSegment(context, buildingGroup, width - 0.16, railingHeight, railingType, [0, baseY, -depth / 2 + 0.08], 0);
  buildRailingSegment(context, buildingGroup, depth - 0.16, railingHeight, railingType, [width / 2 - 0.08, baseY, 0], Math.PI / 2);
  buildRailingSegment(context, buildingGroup, depth - 0.16, railingHeight, railingType, [-width / 2 + 0.08, baseY, 0], Math.PI / 2);
}
