import * as Three from 'three';
import { createBeveledBox } from './geometry';
import type { BuildingContext } from './parts';
import type { FloorPlacement } from './parts';
import { getLouverPlacement } from './placement';

export function buildFacadeLouvers(context: BuildingContext, floor: FloorPlacement, doorCenterX: number) {
  const { buildingGroup, materials, addPart, parameters: { floorHeight } } = context;
  const { index: floorIndex, width, depth, baseY } = floor;

  const { panelWidth, centerX } = getLouverPlacement(width, doorCenterX);
  const slatCount = Math.max(4, Math.floor(panelWidth / 0.15));
  const slatHeight = floorHeight - 0.26;

  addPart(buildingGroup, new Three.BoxGeometry(panelWidth, slatHeight, 0.04), materials.darkMetal, [centerX, baseY + floorHeight / 2, depth / 2 + 0.02], [0, 0, 0], `LouverBack_${floorIndex}`, false);

  for (let partIndex = 0; partIndex < slatCount; partIndex++) {
    const slatX = centerX - panelWidth / 2 + 0.06 + (partIndex / (slatCount - 1)) * (panelWidth - 0.12);
    addPart(
      buildingGroup,
      createBeveledBox(0.06, slatHeight, 0.1, 0.01),
      materials.woodAccent,
      [slatX, baseY + floorHeight / 2, depth / 2 + 0.06],
      [0, 0, 0],
      `LouverSlat_${floorIndex}_${partIndex}`,
      false,
      1.2
    );
  }
}

/* --- Rainwater Downspouts & Corner Brackets --- */
export function buildDownspouts(context: BuildingContext, topY: number) {
  const { buildingGroup, materials, addPart, parameters: { width, depth, foundationHeight } } = context;
  const pipeHeight = topY - foundationHeight + 0.1;
  const pipeX = -width / 2 - 0.07;
  const pipeZ = depth / 2 - 0.22;
  addPart(buildingGroup, new Three.CylinderGeometry(0.045, 0.045, pipeHeight, 8), materials.darkMetal, [pipeX, foundationHeight + pipeHeight / 2, pipeZ], [0, 0, 0], 'Downspout', false);

  addPart(buildingGroup, new Three.CylinderGeometry(0.048, 0.048, 0.22, 8), materials.darkMetal, [pipeX - 0.06, foundationHeight + 0.08, pipeZ], [0, 0, Math.PI / 3], 'DownspoutElbow', false);

  const clampCount = Math.max(2, Math.floor(pipeHeight / 1.8));
  for (let partIndex = 0; partIndex < clampCount; partIndex++) {
    const clampY = foundationHeight + 0.6 + (pipeHeight - 1.1) * (partIndex / Math.max(1, clampCount - 1));
    addPart(buildingGroup, new Three.BoxGeometry(0.14, 0.05, 0.12), materials.metal, [pipeX + 0.04, clampY, pipeZ], [0, 0, 0], 'PipeClamp', false);
  }
}
