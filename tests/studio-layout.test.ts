import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_SIDEBAR_WIDTH_PX,
  MAX_SIDEBAR_WIDTH_PX,
  MIN_SIDEBAR_WIDTH_PX,
  SIDEBAR_KEYBOARD_LARGE_STEP_PX,
  SIDEBAR_KEYBOARD_STEP_PX,
  clampSidebarWidth,
  classifyDockToolId,
  computeKeyboardSidebarWidth,
  computeResizedSidebarWidth,
  computeSidebarWidthBounds,
  groupDockToolIds,
  parseStoredSidebarWidth,
  shouldKeepDropUpOpenAfterClick,
} from '../src/ui/vegetation/studio-layout';

test('sidebar width bounds respect min, max, ratio and minimum stage width', () => {
  assert.deepEqual(computeSidebarWidthBounds(1440), {
    min: MIN_SIDEBAR_WIDTH_PX,
    max: MAX_SIDEBAR_WIDTH_PX,
  });

  // At 1000px viewport: 55% is 550px, 1000 - 360 is 640px -> cap is 550px
  assert.deepEqual(computeSidebarWidthBounds(1000), {
    min: MIN_SIDEBAR_WIDTH_PX,
    max: 550,
  });

  // At very narrow desktop viewport (680px): 680 - 360 = 320px
  assert.deepEqual(computeSidebarWidthBounds(680), {
    min: MIN_SIDEBAR_WIDTH_PX,
    max: 320,
  });
});

test('sidebar width clamping and drag calculation stay within valid bounds', () => {
  assert.equal(clampSidebarWidth(120, 1440), MIN_SIDEBAR_WIDTH_PX);
  assert.equal(clampSidebarWidth(900, 1440), MAX_SIDEBAR_WIDTH_PX);
  assert.equal(clampSidebarWidth(Number.NaN, 1440), DEFAULT_SIDEBAR_WIDTH_PX);

  // Dragging left (lower clientX) widens right-anchored sidebar
  assert.equal(computeResizedSidebarWidth(388, 1052, 952, 1440), 488);
  // Dragging right (higher clientX) narrows right-anchored sidebar
  assert.equal(computeResizedSidebarWidth(388, 1052, 1132, 1440), 308);
  // Excessive drag clamps cleanly
  assert.equal(computeResizedSidebarWidth(388, 1052, 100, 1440), MAX_SIDEBAR_WIDTH_PX);
  assert.equal(computeResizedSidebarWidth(388, 1052, 1400, 1440), MIN_SIDEBAR_WIDTH_PX);
});

test('stored sidebar width parsing and keyboard resizing work safely', () => {
  assert.equal(parseStoredSidebarWidth(null, 1440), DEFAULT_SIDEBAR_WIDTH_PX);
  assert.equal(parseStoredSidebarWidth('invalid', 1440), DEFAULT_SIDEBAR_WIDTH_PX);
  assert.equal(parseStoredSidebarWidth('-50', 1440), DEFAULT_SIDEBAR_WIDTH_PX);
  assert.equal(parseStoredSidebarWidth('460', 1440), 460);
  assert.equal(parseStoredSidebarWidth('950', 1440), MAX_SIDEBAR_WIDTH_PX);

  assert.equal(computeKeyboardSidebarWidth(388, 'ArrowLeft', false, 1440), 388 + SIDEBAR_KEYBOARD_STEP_PX);
  assert.equal(computeKeyboardSidebarWidth(388, 'ArrowRight', false, 1440), 388 - SIDEBAR_KEYBOARD_STEP_PX);
  assert.equal(computeKeyboardSidebarWidth(388, 'ArrowLeft', true, 1440), 388 + SIDEBAR_KEYBOARD_LARGE_STEP_PX);
  assert.equal(computeKeyboardSidebarWidth(388, 'Home', false, 1440), MIN_SIDEBAR_WIDTH_PX);
  assert.equal(computeKeyboardSidebarWidth(388, 'End', false, 1440), MAX_SIDEBAR_WIDTH_PX);
  assert.equal(computeKeyboardSidebarWidth(510, 'Enter', false, 1440), DEFAULT_SIDEBAR_WIDTH_PX);
  assert.equal(computeKeyboardSidebarWidth(388, 'Escape', false, 1440), null);
});

test('bottom dock tool grouping creates coherent drop-up sets across labs', () => {
  const treeGroups = groupDockToolIds([
    'nature-zoom-in',
    'nature-zoom-out',
    'nature-camera-reset',
    'nature-auto-rotate',
    'nature-grid',
    'nature-wireframe',
    'tree-focus-flowers',
    'tree-focus-wood',
  ]);
  assert.deepEqual(
    treeGroups.map(group => ({ key: group.definition.key, toolIds: group.toolIds })),
    [
      {
        key: 'camera',
        toolIds: ['nature-zoom-in', 'nature-zoom-out', 'nature-camera-reset', 'tree-focus-flowers', 'tree-focus-wood'],
      },
      {
        key: 'display',
        toolIds: ['nature-auto-rotate', 'nature-grid', 'nature-wireframe'],
      },
    ],
  );

  const mapGroups = groupDockToolIds([
    'map-tool-orbit',
    'map-tool-move',
    'map-tool-plant',
    'nature-zoom-in',
    'nature-zoom-out',
    'nature-camera-reset',
    'map-view-top',
    'nature-auto-rotate',
    'nature-grid',
    'nature-wireframe',
  ]);
  assert.deepEqual(
    mapGroups.map(group => group.definition.key),
    ['tools', 'camera', 'display'],
  );

  assert.equal(classifyDockToolId('shrub-skeleton'), 'display');
  assert.equal(classifyDockToolId('aquatic-water'), 'display');
  assert.equal(classifyDockToolId('imp-camera-reset'), 'camera');

  assert.equal(shouldKeepDropUpOpenAfterClick('nature-zoom-in', false), true);
  assert.equal(shouldKeepDropUpOpenAfterClick('nature-grid', true), true);
  assert.equal(shouldKeepDropUpOpenAfterClick('nature-camera-reset', false), false);
  assert.equal(shouldKeepDropUpOpenAfterClick('tree-focus-flowers', false), false);
});
