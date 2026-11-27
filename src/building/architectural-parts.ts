import * as Three from 'three';
import { createBeveledBox } from './geometry';
import type { Coordinates } from './geometry';
import type { BuildingContext } from './parts';

export function createPlacedGroup(context: BuildingContext, position: Coordinates, rotationY = 0): BuildingContext {
  const buildingGroup = new Three.Group();
  buildingGroup.position.set(...position);
  buildingGroup.rotation.y = rotationY;
  context.buildingGroup.add(buildingGroup);
  return { ...context, buildingGroup };
}

export function placeBox(
  context: BuildingContext,
  name: string,
  material: Three.Material,
  dimensions: Coordinates,
  position: Coordinates,
  rotation?: Coordinates,
) {
  return context.addPart(context.buildingGroup, createBeveledBox(...dimensions, 0.012), material, position, rotation, name);
}

export function placeBeam(
  context: BuildingContext,
  name: string,
  material: Three.Material,
  start: Coordinates,
  end: Coordinates,
  thickness: number,
) {
  const startPoint = new Three.Vector3(...start);
  const endPoint = new Three.Vector3(...end);
  const direction = endPoint.clone().sub(startPoint);
  const midpoint = startPoint.addScaledVector(direction, 0.5);
  const beam = placeBox(context, name, material, [thickness, direction.length(), thickness], midpoint.toArray());
  beam.quaternion.setFromUnitVectors(new Three.Vector3(0, 1, 0), direction.normalize());
}

const signGlyphs = {
  A: ['010', '101', '111', '101', '101'],
  E: ['111', '100', '110', '100', '111'],
  J: ['111', '001', '001', '101', '010'],
  L: ['100', '100', '100', '100', '111'],
  N: ['1001', '1101', '1011', '1001', '1001'],
  O: ['010', '101', '101', '101', '010'],
} as const;

type SignGlyph = keyof typeof signGlyphs;

export function buildLetterSign(
  context: BuildingContext,
  name: string,
  letters: readonly SignGlyph[],
  material: Three.Material,
  cellSize: number,
) {
  const glyphs = letters.map(letter => signGlyphs[letter]);
  const totalCells = glyphs.reduce((width, glyph) => width + glyph[0].length + 1, -1);
  let characterStart = -totalCells * cellSize / 2;
  for (const glyph of glyphs) {
    for (const [row, pixels] of glyph.entries()) {
      for (const [column, pixel] of Array.from(pixels).entries()) {
        if (pixel !== '1') continue;
        placeBox(context, name, material, [cellSize, cellSize, 0.028],
          [characterStart + (column + 0.5) * cellSize, (2 - row) * cellSize, 0]);
      }
    }
    characterStart += (glyph[0].length + 1) * cellSize;
  }
}
