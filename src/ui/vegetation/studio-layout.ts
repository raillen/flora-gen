export const DEFAULT_SIDEBAR_WIDTH_PX = 388;
export const MIN_SIDEBAR_WIDTH_PX = 280;
export const MAX_SIDEBAR_WIDTH_PX = 680;
export const MAX_SIDEBAR_VIEWPORT_RATIO = 0.55;
export const MIN_STAGE_WIDTH_PX = 360;
export const SIDEBAR_DRAWER_BREAKPOINT_PX = 900;
export const SIDEBAR_KEYBOARD_STEP_PX = 16;
export const SIDEBAR_KEYBOARD_LARGE_STEP_PX = 48;
export const SIDEBAR_WIDTH_STORAGE_KEY = 'flora-gen.sidebar-width';

export interface SidebarWidthBounds {
  readonly min: number;
  readonly max: number;
}

export type DockGroupKey = 'tools' | 'camera' | 'display';

export interface DockGroupDefinition {
  readonly key: DockGroupKey;
  readonly label: string;
  readonly icon: string;
  readonly ariaLabel: string;
  readonly tracksActiveState: boolean;
}

export interface GroupedDockTools {
  readonly definition: DockGroupDefinition;
  readonly toolIds: readonly string[];
}

export const DOCK_GROUP_DEFINITIONS: readonly DockGroupDefinition[] = [
  {
    key: 'tools',
    label: 'Ferramentas',
    icon: 'ph-cursor',
    ariaLabel: 'Ferramentas de edição no terreno',
    tracksActiveState: true,
  },
  {
    key: 'camera',
    label: 'Câmera',
    icon: 'ph-corners-out',
    ariaLabel: 'Controles de câmera e enquadramento',
    tracksActiveState: false,
  },
  {
    key: 'display',
    label: 'Exibição',
    icon: 'ph-sliders-horizontal',
    ariaLabel: 'Opções de exibição da cena',
    tracksActiveState: true,
  },
];

const TOOL_GROUP_BY_ID: Readonly<Record<string, DockGroupKey>> = {
  'map-tool-orbit': 'tools',
  'map-tool-move': 'tools',
  'map-tool-plant': 'tools',
  'nature-zoom-in': 'camera',
  'nature-zoom-out': 'camera',
  'nature-camera-reset': 'camera',
  'imp-zoom-in': 'camera',
  'imp-zoom-out': 'camera',
  'imp-camera-reset': 'camera',
  'map-view-top': 'camera',
  'tree-focus-flowers': 'camera',
  'tree-focus-wood': 'camera',
  'nature-auto-rotate': 'display',
  'nature-grid': 'display',
  'nature-wireframe': 'display',
  'imp-auto-rotate': 'display',
  'imp-grid': 'display',
  'imp-wireframe': 'display',
  'shrub-skeleton': 'display',
  'pond-edit-mode': 'display',
  'aquatic-water': 'display',
  'tree-debug-colliders': 'display',
  'tree-debug-rig': 'display',
  'tree-compare-lod': 'display',
  'tree-compare-ab': 'display',
  'map-debug-colliders': 'display',
};

const REPEATABLE_ZOOM_TOOL_IDS: ReadonlySet<string> = new Set([
  'nature-zoom-in',
  'nature-zoom-out',
  'imp-zoom-in',
  'imp-zoom-out',
]);

/**
 * Computes valid minimum and maximum widths for the right-hand inspector
 * sidebar so the 3D viewport always keeps a usable minimum width.
 */
export function computeSidebarWidthBounds(viewportWidth: number): SidebarWidthBounds {
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    return { min: MIN_SIDEBAR_WIDTH_PX, max: MAX_SIDEBAR_WIDTH_PX };
  }
  const maxByRatio = Math.floor(viewportWidth * MAX_SIDEBAR_VIEWPORT_RATIO);
  const maxByStage = Math.floor(viewportWidth - MIN_STAGE_WIDTH_PX);
  const max = Math.max(MIN_SIDEBAR_WIDTH_PX, Math.min(MAX_SIDEBAR_WIDTH_PX, maxByRatio, maxByStage));
  return { min: MIN_SIDEBAR_WIDTH_PX, max };
}

/**
 * Clamps a requested sidebar width into the valid pixel range for the viewport.
 */
export function clampSidebarWidth(requestedWidth: number, viewportWidth: number): number {
  const bounds = computeSidebarWidthBounds(viewportWidth);
  const baseWidth = Number.isFinite(requestedWidth) ? requestedWidth : DEFAULT_SIDEBAR_WIDTH_PX;
  return Math.round(Math.min(bounds.max, Math.max(bounds.min, baseWidth)));
}

/**
 * Computes the next sidebar width while dragging its left border handle.
 * Moving the pointer left widens the right-anchored sidebar; moving right narrows it.
 */
export function computeResizedSidebarWidth(
  startWidth: number,
  startClientX: number,
  currentClientX: number,
  viewportWidth: number,
): number {
  const deltaX = startClientX - currentClientX;
  return clampSidebarWidth(startWidth + deltaX, viewportWidth);
}

/**
 * Parses a persisted sidebar width from storage, falling back safely to the default.
 */
export function parseStoredSidebarWidth(storedValue: string | null, viewportWidth: number): number {
  if (storedValue === null || storedValue.trim() === '') {
    return clampSidebarWidth(DEFAULT_SIDEBAR_WIDTH_PX, viewportWidth);
  }
  const parsed = Number(storedValue);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return clampSidebarWidth(DEFAULT_SIDEBAR_WIDTH_PX, viewportWidth);
  }
  return clampSidebarWidth(parsed, viewportWidth);
}

/**
 * Computes the next sidebar width for keyboard navigation on the separator handle.
 * Returns null when the pressed key is not handled by the resizer.
 */
export function computeKeyboardSidebarWidth(
  currentWidth: number,
  key: string,
  shiftKey: boolean,
  viewportWidth: number,
): number | null {
  const step = shiftKey ? SIDEBAR_KEYBOARD_LARGE_STEP_PX : SIDEBAR_KEYBOARD_STEP_PX;
  const bounds = computeSidebarWidthBounds(viewportWidth);

  if (key === 'ArrowLeft') {
    return clampSidebarWidth(currentWidth + step, viewportWidth);
  }
  if (key === 'ArrowRight') {
    return clampSidebarWidth(currentWidth - step, viewportWidth);
  }
  if (key === 'Home') {
    return bounds.min;
  }
  if (key === 'End') {
    return bounds.max;
  }
  if (key === 'Enter' || key === '0') {
    return clampSidebarWidth(DEFAULT_SIDEBAR_WIDTH_PX, viewportWidth);
  }
  return null;
}

/**
 * Assigns a bottom-dock viewport tool button ID to its coherent drop-up group.
 */
export function classifyDockToolId(buttonId: string): DockGroupKey {
  return TOOL_GROUP_BY_ID[buttonId] ?? 'display';
}

/**
 * Groups an ordered list of dock tool IDs into non-empty coherent drop-up menus.
 */
export function groupDockToolIds(toolIds: readonly string[]): readonly GroupedDockTools[] {
  const buckets: Record<DockGroupKey, string[]> = {
    tools: [],
    camera: [],
    display: [],
  };

  for (const toolId of toolIds) {
    const groupKey = classifyDockToolId(toolId);
    buckets[groupKey].push(toolId);
  }

  return DOCK_GROUP_DEFINITIONS
    .filter(definition => buckets[definition.key].length > 0)
    .map(definition => ({
      definition,
      toolIds: buckets[definition.key],
    }));
}

/**
 * Determines whether clicking a dock tool inside a drop-up menu should keep the
 * menu open (e.g., repeated zoom steps or toggling multiple display flags).
 */
export function shouldKeepDropUpOpenAfterClick(buttonId: string, isToggleButton: boolean): boolean {
  return isToggleButton || REPEATABLE_ZOOM_TOOL_IDS.has(buttonId);
}
