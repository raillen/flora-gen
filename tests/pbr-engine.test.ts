import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createZipArchive, computeCrc32 } from '../src/export/zip';
import { createParameterLockStore, createRecipeHistory } from '../src/model/assets/history';
import { createTreeRecipe } from '../src/model/assets/tree';
import type { TreeRecipe } from '../src/model/assets/tree';
import { STUDIO_BACKDROP_PRESETS, getStudioBackdropPreset } from '../src/rendering/studio-presets';
import { createTreePbrBundle } from '../src/rendering/vegetation/botanical-textures-v4';
import { createBakedFlowerPbrPixels } from '../src/rendering/vegetation/flower-bake-v6';
import {
  clearPbrEngineCache,
  generateBarkPbrPixels,
  generateFlowerPbrPixels,
  generatePainterlyPbrPixels,
  generateShrubFlowerPbrPixels,
  generateShrubLeafPbrPixels,
  generateSingleFlowerPbrPixels,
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

  const singleFlowers = generateSingleFlowerPbrPixels('ipe-pink', undefined, 0.55, 128);
  assert.equal(singleFlowers.albedo.length, 128 * 128 * 4);
  assert.notDeepEqual(singleFlowers.albedo, flowers.albedo);
});

test('2x2 single-flower PBR atlases produce distinct botanical silhouettes per ornamental species with clean quadrant seams', () => {
  const size = 128;
  const half = size >> 1;
  const speciesList = ['ipe-yellow', 'jacaranda', 'flamboyant', 'cherry', 'quaresmeira', 'magnolia', 'paineira', 'acacia'] as const;
  const opaqueCounts = new Map<string, number>();

  for (const ornamental of speciesList) {
    // Use identical override color so differences prove geometric silhouette diversity, not just palette changes
    const atlas = generateSingleFlowerPbrPixels(ornamental, '#e04880', 0.62, size);
    let opaqueCount = 0;
    let seamOpaque = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const a = atlas.albedo[(y * size + x) * 4 + 3]!;
        if (a > 200) opaqueCount++;
        if ((x === half - 1 || x === half || y === half - 1 || y === half) && a > 0) {
          seamOpaque++;
        }
      }
    }
    assert.ok(opaqueCount > 2500, `${ornamental} single-flower atlas must contain substantial blossom coverage`);
    assert.equal(seamOpaque, 0, `${ornamental} single-flower atlas must keep clean transparent 2x2 quadrant seams`);
    opaqueCounts.set(ornamental, opaqueCount);
  }

  // Distinct botanical morphologies must produce measurably different alpha silhouettes
  assert.notEqual(opaqueCounts.get('acacia'), opaqueCounts.get('paineira'));
  assert.notEqual(opaqueCounts.get('magnolia'), opaqueCounts.get('flamboyant'));
  assert.notEqual(opaqueCounts.get('jacaranda'), opaqueCounts.get('cherry'));
});

test('2x2 foliage PBR atlases keep clean transparent quadrant seams with zero cross-tile bleed', () => {
  const size = 256;
  const half = size >> 1;
  const speciesToVerify = ['oak', 'apple', 'mango', 'spruce'] as const;

  for (const species of speciesToVerify) {
    const atlas = generateTreeFoliagePbrPixels(species, 'summer', 'healthy', undefined, 0.5, size);
    let seamOpaquePixels = 0;
    for (let i = 0; i < size; i++) {
      // Check vertical center seam (x = half - 1 and x = half) and horizontal center seam (y = half - 1 and y = half)
      const verticalLeft = (i * size + (half - 1)) * 4 + 3;
      const verticalRight = (i * size + half) * 4 + 3;
      const horizontalTop = ((half - 1) * size + i) * 4 + 3;
      const horizontalBottom = (half * size + i) * 4 + 3;
      if (
        atlas.albedo[verticalLeft]! > 0 ||
        atlas.albedo[verticalRight]! > 0 ||
        atlas.albedo[horizontalTop]! > 0 ||
        atlas.albedo[horizontalBottom]! > 0
      ) {
        seamOpaquePixels++;
      }
    }
    assert.equal(seamOpaquePixels, 0, `${species} foliage atlas must not bleed across 2x2 quadrant seams`);

    // Verify dilated edge pixels preserve non-zero RGB & height adjacent to opaque leaf borders
    let dilatedNeighbors = 0;
    for (let y = 2; y < size - 2; y++) {
      for (let x = 2; x < size - 2; x++) {
        const idx = (y * size + x) * 4;
        if (atlas.albedo[idx + 3] === 0 && atlas.height[idx]! > 40) {
          dilatedNeighbors++;
        }
      }
    }
    assert.ok(dilatedNeighbors > 400, `${species} foliage atlas must dilate height/RGB beyond cutout alpha to prevent normal edge artifacts`);
  }
});

test('V6-V10 baked 4x4 flower PBR atlas populates all 13 tiles, responds to custom colors, and routes via createTreePbrBundle', () => {
  const baseRecipe = createTreeRecipe('oak', 'PC-IPE-TEST');
  const yellowRecipe: TreeRecipe = {
    ...baseRecipe,
    generatorVersion: 10,
    parameters: {
      ...baseRecipe.parameters,
      ornamental: 'ipe-yellow',
      bloomStage: 'bloom',
      flowerModel: 'baked',
    },
  };
  const customRecipe: TreeRecipe = {
    ...yellowRecipe,
    parameters: { ...yellowRecipe.parameters, flowerColor: '#cc2a7a' },
  };

  const bakedA = createBakedFlowerPbrPixels(yellowRecipe, 256);
  const bakedB = createBakedFlowerPbrPixels(yellowRecipe, 256);
  const bakedCustom = createBakedFlowerPbrPixels(customRecipe, 256);

  assert.equal(bakedA.size, 256);
  assert.deepEqual(bakedA, bakedB);
  assert.notDeepEqual(bakedA.albedo, bakedCustom.albedo);

  const tileSize = 64;
  const expectedTiles = [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14, 15];
  for (const tile of expectedTiles) {
    const col = tile % 4;
    const row = Math.floor(tile / 4);
    let opaqueInTile = 0;
    let transparentInTile = 0;
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        const alpha = bakedA.albedo[((row * tileSize + y) * bakedA.size + col * tileSize + x) * 4 + 3]!;
        if (alpha > 200) opaqueInTile++;
        if (alpha === 0) transparentInTile++;
      }
    }
    assert.ok(opaqueInTile > 60, `tile ${tile} must contain rasterized blossom pixels`);
    assert.ok(transparentInTile > 60, `tile ${tile} must preserve transparent silhouette cutout`);
  }

  const bundleV10 = createTreePbrBundle(yellowRecipe, 256);
  assert.deepEqual(bundleV10.flowers, bakedA);

  const bundleV5 = createTreePbrBundle({ ...yellowRecipe, generatorVersion: 5 }, 128);
  assert.notDeepEqual(bundleV5.flowers.albedo, generateFlowerPbrPixels('ipe-yellow', undefined, yellowRecipe.parameters.surfaceRoughness, 128).albedo);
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

test('ornamental flowering trees generate species-accurate non-oak foliage with clean 2x2 seams', () => {
  const size = 128;
  const half = size / 2;
  const oakBaseline = generateTreeFoliagePbrPixels('oak', 'summer', 'healthy', undefined, 0.5, size);
  const ornamentals = ['acacia', 'flamboyant', 'jacaranda', 'ipe-yellow', 'quaresmeira', 'magnolia', 'cherry'] as const;
  const hashes = new Set<string>();

  for (const ornamental of ornamentals) {
    const atlas = generateTreeFoliagePbrPixels('oak', 'summer', 'healthy', undefined, 0.5, size, ornamental);
    assert.notDeepEqual(atlas.albedo, oakBaseline.albedo, `${ornamental} must not fall back to generic oak foliage`);

    let opaque = 0;
    let seamOpaque = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const a = atlas.albedo[(y * size + x) * 4 + 3]!;
        if (a > 128) opaque++;
        const onSeam = x === 0 || x === size - 1 || y === 0 || y === size - 1 || x === half - 1 || x === half || y === half - 1 || y === half;
        if (onSeam && a > 128) seamOpaque++;
      }
    }
    assert.ok(opaque > size * size * 0.10, `${ornamental} foliage atlas must have visible leaf coverage`);
    assert.equal(seamOpaque, 0, `${ornamental} 2x2 foliage atlas seams must stay transparent`);
    hashes.add(`${opaque}:${atlas.albedo[(32 * size + 32) * 4]}`);
  }
  assert.ok(hashes.size >= 4, 'ornamental foliage presets must paint distinct botanical leaf silhouettes');
});

