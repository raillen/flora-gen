import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createZipArchive, computeCrc32 } from '../src/export/zip';
import { createParameterLockStore, createRecipeHistory } from '../src/model/assets/history';
import { STUDIO_BACKDROP_PRESETS, getStudioBackdropPreset } from '../src/rendering/studio-presets';
import {
  clearPbrEngineCache,
  generateBarkPbrPixels,
  generateFlowerPbrPixels,
  generatePainterlyPbrPixels,
  generateShrubFlowerPbrPixels,
  generateShrubLeafPbrPixels,
  generateTreeFoliagePbrPixels,
} from '../src/rendering/vegetation/pbr-engine';

test('PBR bark engine is deterministic, species-distinct, and emits all 5 valid maps', () => {
  clearPbrEngineCache();
  const oakA = generateBarkPbrPixels({ species: 'oak', barkFissures: 0.75, barkFibers: 0.5 }, 64);
  const oakB = generateBarkPbrPixels({ species: 'oak', barkFissures: 0.75, barkFibers: 0.5 }, 64);
  const birch = generateBarkPbrPixels({ species: 'birch', barkFissures: 0.75, barkFibers: 0.5 }, 64);
  const shrub = generateBarkPbrPixels({ species: 'shrub', barkFissures: 0.6 }, 64);

  assert.deepEqual(oakA, oakB);
  assert.notDeepEqual(oakA.albedo, birch.albedo);
  assert.notDeepEqual(oakA.albedo, shrub.albedo);

  for (const channel of [oakA.albedo, oakA.normal, oakA.roughness, oakA.ao, oakA.height]) {
    assert.equal(channel.length, 64 * 64 * 4);
    for (let i = 3; i < channel.length; i += 4) {
      assert.equal(channel[i], 255);
    }
  }
});

test('PBR tree foliage and flower atlases produce cutout alpha, normals, AO, and custom colors', () => {
  const oakLeaves = generateTreeFoliagePbrPixels('oak', 'summer', 'healthy', undefined, 0.5, 128);
  const customLeaves = generateTreeFoliagePbrPixels('oak', 'summer', 'healthy', '#2d7a42', 0.5, 128);
  assert.notDeepEqual(oakLeaves.albedo, customLeaves.albedo);

  let opaquePixels = 0;
  let transparentPixels = 0;
  for (let i = 3; i < oakLeaves.albedo.length; i += 4) {
    if (oakLeaves.albedo[i]! > 200) opaquePixels++;
    if (oakLeaves.albedo[i]! === 0) transparentPixels++;
  }
  assert.ok(opaquePixels > 1000, 'foliage atlas must contain opaque leaf pixels');
  assert.ok(transparentPixels > 1000, 'foliage atlas must contain transparent cutout pixels');

  const flowers = generateFlowerPbrPixels('ipe-yellow', undefined, 0.55, 128);
  assert.equal(flowers.normal.length, 128 * 128 * 4);
  assert.equal(flowers.ao.length, 128 * 128 * 4);
});

test('PBR shrub leaf, shrub flower, and painterly textures are deterministic and responsive', () => {
  const leafA = generateShrubLeafPbrPixels('hydrangea', '#3d7432', 0.4, undefined, 64);
  const leafB = generateShrubLeafPbrPixels('hydrangea', '#649e40', 0.4, undefined, 64);
  assert.notDeepEqual(leafA.albedo, leafB.albedo);

  const petal = generateShrubFlowerPbrPixels('azalea', '#d9487b', 0.5, 64);
  assert.equal(petal.roughness.length, 64 * 64 * 4);

  const paintA = generatePainterlyPbrPixels(4, 0.65, 64);
  const paintB = generatePainterlyPbrPixels(4, 0.65, 64);
  assert.deepEqual(paintA, paintB);
  assert.equal(paintA.normal.length, 64 * 64 * 4);
});

test('ZIP builder produces valid deterministic PKZIP 2.0 archives with accurate CRC32', () => {
  const textBytes = new TextEncoder().encode('123456789');
  assert.equal(computeCrc32(textBytes), 0xcbf43926);

  const archiveA = createZipArchive([
    { name: 'bark/albedo.png', data: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]) },
    { name: 'materials.json', data: new TextEncoder().encode('{"slotCount":1}') },
  ]);
  const archiveB = createZipArchive([
    { name: 'bark/albedo.png', data: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]) },
    { name: 'materials.json', data: new TextEncoder().encode('{"slotCount":1}') },
  ]);

  assert.deepEqual(archiveA, archiveB);
  const view = new DataView(archiveA.buffer, archiveA.byteOffset, archiveA.byteLength);
  // Local file header signature
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // End of central directory signature at tail (no comment)
  const eocdOffset = archiveA.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(view.getUint16(eocdOffset + 8, true), 2);
  assert.equal(view.getUint16(eocdOffset + 10, true), 2);
});

test('recipe history deduplicates states, supports undo/redo, and truncates forward branch', () => {
  const history = createRecipeHistory({ seed: 1, height: 6 });
  assert.equal(history.canUndo(), false);
  assert.equal(history.canRedo(), false);

  history.push({ seed: 1, height: 6 });
  assert.equal(history.canUndo(), false);

  history.push({ seed: 2, height: 8 });
  history.push({ seed: 3, height: 10 });
  assert.equal(history.canUndo(), true);

  assert.deepEqual(history.undo(), { seed: 2, height: 8 });
  assert.equal(history.canRedo(), true);
  assert.deepEqual(history.redo(), { seed: 3, height: 10 });

  assert.deepEqual(history.undo(), { seed: 2, height: 8 });
  history.push({ seed: 4, height: 12 });
  assert.equal(history.canRedo(), false);
  assert.deepEqual(history.current(), { seed: 4, height: 12 });
});

test('parameter lock store toggles individual and group locks', () => {
  const locks = createParameterLockStore();
  assert.equal(locks.isLocked('height'), false);
  assert.equal(locks.toggle('height'), true);
  assert.equal(locks.isLocked('height'), true);

  assert.equal(locks.isGroupLocked(['height', 'canopy']), false);
  assert.equal(locks.toggleGroup(['height', 'canopy']), true);
  assert.equal(locks.isGroupLocked(['height', 'canopy']), true);

  locks.clear();
  assert.equal(locks.isLocked('height'), false);
});

test('studio backdrop presets expose 4 distinct configurations', () => {
  assert.equal(STUDIO_BACKDROP_PRESETS.length, 4);
  assert.equal(getStudioBackdropPreset('studio-dark').isDark, true);
  assert.equal(getStudioBackdropPreset('studio-light').isDark, false);
});
