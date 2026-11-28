import * as Three from 'three';

/** Shared stage furniture so every lab sees the same ground grid. */
export function createStageGrid(y = -0.41): Three.GridHelper {
  const grid = new Three.GridHelper(34, 34, 0xcbd5e1, 0xe2e8f0);
  grid.position.y = y;
  for (const material of [grid.material].flat()) {
    material.transparent = true;
    material.opacity = 0.55;
  }
  return grid;
}
