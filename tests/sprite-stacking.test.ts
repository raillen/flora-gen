import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSpriteStackManifest,
  computeSpriteStackSheetLayout,
  computeSpriteStackSlabs,
  computeStackedLayerTransform,
  processSpriteStackSliceRgba,
} from '../src/core/spritestack/sprite-stack-math';
import {
  buildSpriteStackIntegrationReadme,
  buildSpriteStackStandaloneHtml,
} from '../src/export/sprite-stack-export';
import {
  clampSpriteStackConfig,
  DEFAULT_SPRITE_STACK_CONFIG,
  SPRITE_STACK_PRESET_CATALOG,
} from '../src/model/assets/spritestack';

test('Sprite Stacking config clamps bounds and validates all curated presets', () => {
  const clamped = clampSpriteStackConfig({
    sliceCount: 999,
    sliceResolution: 4,
    sliceOverlap: 0.2,
    outlinePixels: 10,
    heightShading: 2,
    layerSpacingPx: 10,
    pitchDeg: 5,
    sheetLayout: 'invalid' as never,
  });

  assert.equal(clamped.sliceCount, 64);
  assert.equal(clamped.sliceResolution, 24);
  assert.equal(clamped.sliceOverlap, 1.0);
  assert.equal(clamped.outlinePixels, 2);
  assert.equal(clamped.heightShading, 0.55);
  assert.equal(clamped.layerSpacingPx, 3.0);
  assert.equal(clamped.pitchDeg, 15);
  assert.equal(clamped.sheetLayout, DEFAULT_SPRITE_STACK_CONFIG.sheetLayout);

  assert.equal(SPRITE_STACK_PRESET_CATALOG.length, 5);
  for (const preset of SPRITE_STACK_PRESET_CATALOG) {
    const validated = clampSpriteStackConfig(preset.config);
    assert.deepEqual(validated, preset.config);
  }
});

test('computeSpriteStackSheetLayout produces exact UV and pixel bounds across all 3 layouts', () => {
  const horiz = computeSpriteStackSheetLayout(32, 64, 'horizontal-strip');
  assert.equal(horiz.cols, 32);
  assert.equal(horiz.rows, 1);
  assert.equal(horiz.sheetWidth, 2048);
  assert.equal(horiz.sheetHeight, 64);
  assert.equal(horiz.slices.length, 32);
  assert.equal(horiz.slices[0]!.x, 0);
  assert.equal(horiz.slices[0]!.normalizedHeight, 0);
  assert.equal(horiz.slices[31]!.x, 31 * 64);
  assert.equal(horiz.slices[31]!.normalizedHeight, 1);

  const vert = computeSpriteStackSheetLayout(16, 32, 'vertical-strip');
  assert.equal(vert.cols, 1);
  assert.equal(vert.rows, 16);
  assert.equal(vert.sheetWidth, 32);
  assert.equal(vert.sheetHeight, 512);

  const grid = computeSpriteStackSheetLayout(48, 96, 'compact-grid');
  assert.equal(grid.cols, 7);
  assert.equal(grid.rows, 7);
  assert.equal(grid.sheetWidth, 672);
  assert.equal(grid.sheetHeight, 672);
  for (const rect of grid.slices) {
    assert.ok(rect.u0 >= 0 && rect.u1 <= 1 && rect.u1 > rect.u0);
    assert.ok(rect.v0 >= 0 && rect.v1 <= 1 && rect.v1 > rect.v0);
  }
});

test('computeSpriteStackSlabs and computeStackedLayerTransform stay monotonic from base to apex', () => {
  const slabs = computeSpriteStackSlabs(0, 8.0, 32, 1.45);
  assert.equal(slabs.length, 32);
  assert.ok(slabs[0]!.yBottom <= 0);
  assert.ok(slabs[31]!.yTop >= 8.0);
  for (let i = 1; i < slabs.length; i++) {
    assert.ok(slabs[i]!.yCenter > slabs[i - 1]!.yCenter);
    // Overlap > 1 guarantees adjacent slabs interlock without horizontal gaps
    assert.ok(slabs[i]!.yBottom < slabs[i - 1]!.yTop);
  }

  const baseTf = computeStackedLayerTransform(0, 32, 0.5, 42, 1.4, 0.34);
  const topTf = computeStackedLayerTransform(31, 32, 0.5, 42, 1.4, 0.34);
  assert.equal(baseTf.offsetY, 0);
  assert.ok(topTf.offsetY < -20);
  assert.ok(topTf.shadeMultiplier > baseTf.shadeMultiplier);
  assert.ok(baseTf.scaleY > 0.5 && baseTf.scaleY < 0.8);
});

test('processSpriteStackSliceRgba quantizes pixels, shades height, and draws crisp 1px silhouette outline', () => {
  const size = 9;
  const rgba = new Uint8ClampedArray(size * size * 4);
  // Single opaque green pixel in the exact center (4, 4)
  const centerIdx = (4 * size + 4) * 4;
  rgba[centerIdx] = 92;
  rgba[centerIdx + 1] = 188;
  rgba[centerIdx + 2] = 74;
  rgba[centerIdx + 3] = 255;

  const baseSlice = processSpriteStackSliceRgba(rgba, size, {
    normalizedHeight: 0,
    pixelArtMode: true,
    colorLevels: 12,
    outlinePixels: 1,
    heightShading: 0.36,
  });
  const topSlice = processSpriteStackSliceRgba(rgba, size, {
    normalizedHeight: 1,
    pixelArtMode: true,
    colorLevels: 12,
    outlinePixels: 1,
    heightShading: 0.36,
  });

  // Top slice must be brighter than base slice due to height AO shading
  assert.ok(topSlice[centerIdx + 1]! > baseSlice[centerIdx + 1]!);
  // Immediate cardinal neighbor (4, 3) must receive opaque dark outline
  const neighborIdx = (3 * size + 4) * 4;
  assert.equal(topSlice[neighborIdx + 3], 255);
  assert.ok(topSlice[neighborIdx + 1]! < 45);
  // Distant corner (0, 0) stays fully transparent
  assert.equal(topSlice[3], 0);
});

test('Sprite Stacking manifest, README, and standalone HTML preview serialize deterministically', () => {
  const manifest = buildSpriteStackManifest(
    'tree-oak',
    DEFAULT_SPRITE_STACK_CONFIG,
    [6.4, 8.2, 6.1],
    6.9,
  );
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.sliceCount, 32);
  assert.equal(manifest.sheetWidth, 2048);
  assert.equal(manifest.slices.length, 32);

  const readme = buildSpriteStackIntegrationReadme(manifest);
  assert.ok(readme.includes('GameMaker'));
  assert.ok(readme.includes('Godot 4'));
  assert.ok(readme.includes('tree-oak-spritestack.png'));

  const html = buildSpriteStackStandaloneHtml(manifest, 'data:image/png;base64,AA==');
  assert.ok(html.includes('Sprite Stacking'));
  assert.ok(html.includes('requestAnimationFrame'));
  assert.ok(html.includes('tree-oak'));
});
