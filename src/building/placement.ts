import type { BuildingParameters } from '../model/parameters';

export function getDoorCenterX(width: number, doorWidth: number, doorPosition: BuildingParameters['doorPosition']) {
  const margin = doorWidth / 2 + 0.6;
  const maximumOffset = Math.max(0, width / 2 - margin);
  if (doorPosition === 'left') return -maximumOffset * 0.7;
  if (doorPosition === 'right') return maximumOffset * 0.7;
  return 0;
}

export function getLouverPlacement(width: number, doorCenterX: number) {
  const panelWidth = Math.min(1.15, width * 0.2);
  const sideSign = doorCenterX <= 0 ? 1 : -1;
  return { panelWidth, centerX: sideSign * (width / 2 - panelWidth * 0.58) };
}
