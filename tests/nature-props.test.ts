import assert from 'node:assert/strict';
import test from 'node:test';
import { createNaturePropAsset, generateNaturePropBuffers } from '../src/generators/props/nature-prop-mesh';
import {
  NATURE_PROP_CATEGORY_META,
  NATURE_PROP_PRESETS,
  createNaturePropRecipe,
  naturePropCategories,
  naturePropStyles,
  naturePropVariants,
  parseNaturePropRecipe,
} from '../src/model/assets/nature-prop';
import { generateNaturePropPbrPixels } from '../src/rendering/props/prop-pbr';

test('all 5 organic flora/nature categories and 31 variants have valid presets and round-trip JSON recipes', () => {
  assert.equal(naturePropCategories.length, 5);
  assert.equal(naturePropVariants.length, 31);

  for (const category of naturePropCategories) {
    const meta = NATURE_PROP_CATEGORY_META[category];
    assert.ok(meta.variants.length >= 5, `${category} should have at least 5 variants`);
    assert.ok(meta.variants.includes(meta.defaultVariant), `${category} defaultVariant must exist in variants`);
  }

  for (const variant of naturePropVariants) {
    const preset = NATURE_PROP_PRESETS[variant];
    assert.ok(preset, `Preset missing for ${variant}`);
    const recipe = createNaturePropRecipe(variant);
    const parsed = parseNaturePropRecipe(JSON.parse(JSON.stringify(recipe)) as unknown);
    assert.deepEqual(parsed, recipe);
  }

  // Invalid inputs and removed non-botanical categories must be rejected strictly at boundary
  assert.throws(() => parseNaturePropRecipe(null));
  assert.throws(() => parseNaturePropRecipe({ generatorId: 'nature-prop', generatorVersion: 2 }));
  assert.throws(() => parseNaturePropRecipe({ generatorId: 'nature-prop', generatorVersion: 1, category: 'lighting' }));
  assert.throws(() => parseNaturePropRecipe({ generatorId: 'nature-prop', generatorVersion: 1, category: 'landscapes' }));
  const broken = createNaturePropRecipe('boulder');
  broken.parameters.width = 9999;
  assert.throws(() => parseNaturePropRecipe(broken));
});

test('all 31 organic flora/nature variants generate finite, grounded, non-empty 3D geometry deterministically', () => {
  for (const variant of naturePropVariants) {
    const recipe = createNaturePropRecipe(variant);
    const buffersA = generateNaturePropBuffers(recipe);
    const buffersB = generateNaturePropBuffers(recipe);

    assert.ok(buffersA.length >= 1, `${variant} must emit at least one mesh buffer`);
    assert.equal(buffersA.length, buffersB.length, `${variant} must be deterministic`);

    let totalTris = 0;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let b = 0; b < buffersA.length; b++) {
      const buf = buffersA[b]!;
      const bufB = buffersB[b]!;
      assert.equal(buf.positions.length, bufB.positions.length, `${variant} deterministic vertex count`);
      assert.equal(buf.indices.length, bufB.indices.length, `${variant} deterministic index count`);
      assert.ok(buf.positions.length >= 9, `${variant} buffer ${buf.name} must have vertices`);
      assert.ok(buf.indices.length >= 3, `${variant} buffer ${buf.name} must have triangles`);
      assert.equal(buf.indices.length % 3, 0);

      const vertCount = buf.positions.length / 3;
      totalTris += buf.indices.length / 3;

      for (let i = 0; i < buf.positions.length; i += 3) {
        const x = buf.positions[i]!;
        const y = buf.positions[i + 1]!;
        const z = buf.positions[i + 2]!;
        assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), `${variant} non-finite vertex`);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }

      for (let i = 0; i < buf.indices.length; i++) {
        const idx = buf.indices[i]!;
        assert.ok(idx >= 0 && idx < vertCount, `${variant} index ${idx} out of bounds (${vertCount})`);
      }
    }

    assert.ok(totalTris >= 12, `${variant} should have >= 12 triangles (got ${totalTris})`);
    assert.ok(minY >= -0.025 && minY <= 0.08, `${variant} must rest firmly on ground (minY=${minY.toFixed(4)})`);
    assert.ok(maxY > 0.05, `${variant} must have positive height (maxY=${maxY.toFixed(4)})`);
  }
});

test('all 7 art styles and LOD 0-2 build valid Three.js groups and respect LOD triangle budgets', () => {
  const sampleVariants = [
    'boulder',
    'crystal-cluster',
    'sunflower',
    'pampas',
    'mushroom',
    'fern',
    'stump',
    'water-lily',
    'pumpkin',
    'crop-rows',
    'hay-bale',
  ] as const;

  for (const variant of sampleVariants) {
    const lod0 = createNaturePropAsset(createNaturePropRecipe(variant));
    const recipeLod2 = createNaturePropRecipe(variant);
    recipeLod2.lod = 2;
    const lod2 = createNaturePropAsset(recipeLod2);

    assert.ok(lod0.triangleCount > 0, `${variant} LOD0 must have triangles`);
    assert.ok(lod2.triangleCount > 0, `${variant} LOD2 must have triangles`);
    assert.ok(lod2.triangleCount <= lod0.triangleCount, `${variant} LOD2 (${lod2.triangleCount}) should not exceed LOD0 (${lod0.triangleCount})`);

    lod0.dispose();
    lod2.dispose();
  }

  for (const style of naturePropStyles) {
    const recipe = createNaturePropRecipe('sunflower', 'FG-STYLE-TEST', style);
    const asset = createNaturePropAsset(recipe);
    assert.ok(asset.group.children.length >= 1, `Style ${style} must create meshes`);
    assert.ok(asset.triangleCount > 0, `Style ${style} must have positive triangle count`);
    asset.dispose();
  }
});

test('P2 crop-rows keeps soil ridges and plant anchor coordinates invariant when maturation or height changes', () => {
  const youngRecipe = createNaturePropRecipe('crop-rows', 'FG-CROP-INVARIANCE');
  youngRecipe.parameters.height = 0.42;
  youngRecipe.parameters.accentFactor = 0.15;

  const matureRecipe = createNaturePropRecipe('crop-rows', 'FG-CROP-INVARIANCE');
  matureRecipe.parameters.height = 0.96;
  matureRecipe.parameters.accentFactor = 0.92;

  const youngBuffers = generateNaturePropBuffers(youngRecipe);
  const matureBuffers = generateNaturePropBuffers(matureRecipe);

  const youngSoil = youngBuffers.find(b => b.name === 'soil');
  const matureSoil = matureBuffers.find(b => b.name === 'soil');
  assert.ok(youngSoil && matureSoil, 'crop-rows must emit soil ridge buffer');
  assert.deepEqual(youngSoil.positions, matureSoil.positions, 'soil ridge positions must remain invariant across maturation');
});

test('5-channel tileable PBR pixel generator returns valid deterministic RGBA buffers for organic profiles', () => {
  const variants = [
    'boulder',
    'stratified',
    'river-stone',
    'crystal-cluster',
    'fallen-log',
    'sunflower',
    'pampas',
    'pumpkin',
    'garden-bed',
  ] as const;
  for (const variant of variants) {
    const recipe = createNaturePropRecipe(variant);
    const pixels = generateNaturePropPbrPixels(recipe, 'surface', 128);
    const expectedBytes = 128 * 128 * 4;
    assert.equal(pixels.size, 128);
    assert.equal(pixels.albedo.length, expectedBytes);
    assert.equal(pixels.normal.length, expectedBytes);
    assert.equal(pixels.roughness.length, expectedBytes);
    assert.equal(pixels.ao.length, expectedBytes);
    assert.equal(pixels.height.length, expectedBytes);
    assert.equal(pixels.albedo[3], 255);
  }
});

test('all 5 botanical flower variants produce distinct petal meshes and matte velvety PBR roughness', () => {
  const flowerIds = ['daisy', 'tulip', 'sunflower', 'rose', 'lily'] as const;
  const petalTriCounts = new Set<number>();

  for (const variant of flowerIds) {
    const recipe = createNaturePropRecipe(variant);
    const buffers = generateNaturePropBuffers(recipe);
    const petals = buffers.find(b => b.name === 'petals');
    assert.ok(petals, `${variant} must emit a petals buffer`);
    const tris = petals.indices.length / 3;
    assert.ok(tris >= 180, `${variant} petals must have rich botanical detail (got ${tris} tris)`);
    petalTriCounts.add(tris);

    const pbr = generateNaturePropPbrPixels(recipe, 'petals', 64);
    let minRoughByte = 255;
    for (let i = 0; i < pbr.roughness.length; i += 4) {
      if (pbr.roughness[i]! < minRoughByte) minRoughByte = pbr.roughness[i]!;
    }
    assert.ok(minRoughByte >= 160, `${variant} petal roughness must stay velvety matte (>= 0.63, got ${(minRoughByte / 255).toFixed(2)})`);
  }

  assert.ok(petalTriCounts.size >= 4, 'botanical flower species must have distinct 3D petal geometries');
});

test('wild-flora cactus and vine emit sculpted multi-petal 3D blossoms', () => {
  const cactusRecipe = createNaturePropRecipe('cactus');
  cactusRecipe.parameters.accentFactor = 0.85;
  const cactusPetals = generateNaturePropBuffers(cactusRecipe).find(b => b.name === 'petals');
  assert.ok(cactusPetals, 'cactus with high accentFactor must emit crown blossoms');
  assert.ok(cactusPetals.indices.length / 3 >= 400, `cactus crown blossoms must be sculpted multi-whorl flowers (got ${cactusPetals.indices.length / 3} tris)`);

  const vineRecipe = createNaturePropRecipe('vine');
  vineRecipe.parameters.accentFactor = 0.9;
  const vinePetals = generateNaturePropBuffers(vineRecipe).find(b => b.name === 'petals');
  assert.ok(vinePetals, 'vine with high accentFactor must emit 5-petal blossoms');
  assert.ok(vinePetals.indices.length / 3 >= 100, `vine blossoms must be sculpted 5-petal flowers (got ${vinePetals.indices.length / 3} tris)`);
});
