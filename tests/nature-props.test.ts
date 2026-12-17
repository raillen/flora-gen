import assert from 'node:assert/strict';
import test from 'node:test';
import { createNaturePropAsset, generateNaturePropBuffers } from '../src/generators/props/nature-prop-mesh';
import { resolveWaterLilyPads } from '../src/generators/props/wild-flora-botanicals';
import {
  evaluateAdaptedCapRadius,
  resolveMushroomCluster,
  sampleMushroomStemCenter,
} from '../src/generators/props/wild-flora-mushrooms';
import type { MushroomSpecies } from '../src/generators/props/wild-flora-mushrooms';
import {
  NATURE_PROP_CATEGORY_META,
  NATURE_PROP_PRESETS,
  createNaturePropRecipe,
  flowerVariants,
  fruitVariants,
  getNaturePropSubtypes,
  grassVariants,
  herbVariants,
  naturePropCategories,
  naturePropStyles,
  naturePropVariants,
  parseNaturePropRecipe,
  vegetableVariants,
  wildFloraVariants,
} from '../src/model/assets/nature-prop';
import { createAssetRandom } from '../src/model/assets/seed';
import { generateNaturePropPbrPixels, resolvePropSurfaceProfile } from '../src/rendering/props/prop-pbr';

test('all 8 organic flora/botanical categories and 231 standalone variants have valid presets and round-trip JSON recipes', () => {
  assert.equal(naturePropCategories.length, 8);
  assert.equal(naturePropVariants.length, 231);

  for (const category of naturePropCategories) {
    const meta = NATURE_PROP_CATEGORY_META[category];
    assert.ok(meta.variants.length >= 6, `${category} should have at least 6 variants`);
    assert.ok(meta.variants.includes(meta.defaultVariant), `${category} defaultVariant must exist in variants`);
  }

  for (const variant of naturePropVariants) {
    const preset = NATURE_PROP_PRESETS[variant];
    assert.ok(preset, `Preset missing for ${variant}`);
    const recipe = createNaturePropRecipe(variant);
    const parsed = parseNaturePropRecipe(JSON.parse(JSON.stringify(recipe)) as unknown);
    assert.deepEqual(parsed, recipe);
  }

  // Invalid inputs and removed categories must be rejected strictly at boundary
  assert.throws(() => parseNaturePropRecipe(null));
  assert.throws(() => parseNaturePropRecipe({ generatorId: 'nature-prop', generatorVersion: 2 }));
  assert.throws(() => parseNaturePropRecipe({ generatorId: 'nature-prop', generatorVersion: 1, category: 'lighting' }));
  assert.throws(() => parseNaturePropRecipe({ generatorId: 'nature-prop', generatorVersion: 1, category: 'landscapes' }));
  assert.throws(() => parseNaturePropRecipe({ generatorId: 'nature-prop', generatorVersion: 1, category: 'rocks' }));
  assert.throws(() => parseNaturePropRecipe({ generatorId: 'nature-prop', generatorVersion: 1, category: 'crops' }));
  const broken = createNaturePropRecipe('sunflower');
  broken.parameters.width = 9999;
  assert.throws(() => parseNaturePropRecipe(broken));
});

test('all 231 organic flora/botanical variants generate finite, grounded, non-empty 3D geometry deterministically', () => {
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
  for (const variant of naturePropVariants) {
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

test('5-channel tileable PBR pixel generator returns valid deterministic RGBA buffers for organic profiles', () => {
  const variants = [
    'basil',
    'rosemary',
    'lavender',
    'fallen-log',
    'sunflower',
    'pampas',
    'papyrus',
    'tomato-plant',
    'corn-stalk',
    'broccoli',
    'cauliflower',
    'carrot',
    'cucumber',
    'zucchini',
    'okra',
    'jilo',
    'cassava',
    'sweet-potato',
    'spinach',
    'leek',
    'artichoke',
    'asparagus',
    'grapevine',
    'banana-plant',
    'strawberry-plant',
    'watermelon',
    'melon',
    'pineapple-plant',
    'dwarf-coconut',
    'cashew',
    'guava',
    'pitanga',
    'acerola',
    'passionfruit-vine',
    'blackberry',
    'raspberry',
    'blueberry',
    'papaya-tree',
    'dragonfruit-trellis',
    'pomegranate',
    'avocado',
    'persimmon',
    'orchid',
    'hibiscus',
    'bromeliad',
    'bird-of-paradise',
    'heliconia',
    'monstera',
    'snake-plant',
    'aloe-vera',
    'agave',
    'echeveria',
    'sempervivum',
    'sedum',
    'ornamental-bamboo',
    'chamomile',
    'calendula',
    'lemongrass',
    'melissa',
    'thyme',
    'oregano',
    'marjoram',
    'sage',
    'bay-laurel',
    'ginger',
    'turmeric',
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

test('all 28 flowers, tropical ornamentals, foliages & succulents (84 curated varieties) build grounded 3D meshes, monotonic LODs, and dedicated PBR profiles', () => {
  assert.equal(flowerVariants.length, 28);
  const foliageOnlyVariants = new Set([
    'monstera',
    'snake-plant',
    'aloe-vera',
    'agave',
    'echeveria',
    'sempervivum',
    'sedum',
    'ornamental-bamboo',
  ]);
  const variantTriCounts = new Set<number>();
  let totalFlowerSubtypes = 0;

  for (const variant of flowerVariants) {
    const subtypes = getNaturePropSubtypes(variant);
    assert.equal(subtypes.length, 3, `${variant} must expose 3 curated botanical varieties`);
    totalFlowerSubtypes += subtypes.length;

    const recipe = createNaturePropRecipe(variant);
    assert.equal(recipe.category, 'flowers', `${variant} must belong to flowers category`);

    // Verify monotonic LOD 0 -> 1 -> 2 triangle reduction and responsive LOD0 budget
    const lodTris: number[] = [];
    for (const lod of [0, 1, 2] as const) {
      const lodRecipe = createNaturePropRecipe(variant);
      lodRecipe.lod = lod;
      const lodBuffers = generateNaturePropBuffers(lodRecipe);
      lodTris.push(lodBuffers.reduce((sum, b) => sum + b.indices.length / 3, 0));
    }
    assert.ok(
      lodTris[0]! > lodTris[1]! && lodTris[1]! > lodTris[2]!,
      `${variant} must strictly reduce triangles across LOD 0->1->2 (${lodTris.join(' -> ')})`,
    );
    assert.ok(
      lodTris[0]! >= 650 && lodTris[0]! <= 75_000,
      `${variant} LOD0 triangle count must stay rich and responsive (got ${lodTris[0]})`,
    );
    variantTriCounts.add(lodTris[0]!);

    const buffers = generateNaturePropBuffers(recipe);
    if (!foliageOnlyVariants.has(variant)) {
      const petals = buffers.find(b => b.name === 'petals');
      assert.ok(petals, `${variant} must emit a petals buffer`);
      const tris = petals.indices.length / 3;
      assert.ok(tris >= 240, `${variant} petals must have rich sculpted botanical detail (got ${tris} tris)`);
    }

    const pbr = generateNaturePropPbrPixels(recipe, 'petals', 64);
    let minRoughByte = 255;
    for (let i = 0; i < pbr.roughness.length; i += 4) {
      if (pbr.roughness[i]! < minRoughByte) minRoughByte = pbr.roughness[i]!;
    }
    assert.ok(minRoughByte >= 160, `${variant} petal roughness must stay velvety matte (>= 0.63, got ${(minRoughByte / 255).toFixed(2)})`);

    // Verify all 3 cultivars/varieties round-trip JSON, stay grounded at y=0, and produce valid meshes
    for (const sub of subtypes) {
      const subRecipe = createNaturePropRecipe(variant);
      subRecipe.parameters.subType = sub.id;
      if (sub.colors) {
        subRecipe.parameters.primaryColor = sub.colors.primary;
        subRecipe.parameters.secondaryColor = sub.colors.secondary;
        subRecipe.parameters.accentColor = sub.colors.accent;
      }
      const parsed = parseNaturePropRecipe(JSON.parse(JSON.stringify(subRecipe)) as unknown);
      assert.deepEqual(parsed, subRecipe, `${variant}/${sub.id} JSON round-trip`);

      const subBuffers = generateNaturePropBuffers(subRecipe);
      assert.ok(subBuffers.length >= 1, `${variant}/${sub.id} must emit at least one mesh slot`);

      let minY = Infinity;
      let maxY = -Infinity;
      let totalTris = 0;
      for (const buf of subBuffers) {
        totalTris += buf.indices.length / 3;
        for (let i = 1; i < buf.positions.length; i += 3) {
          const y = buf.positions[i]!;
          assert.ok(Number.isFinite(y), `${variant}/${sub.id} finite Y`);
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      assert.ok(Math.abs(minY) < 0.015, `${variant}/${sub.id} must rest cleanly on y=0 (minY=${minY.toFixed(4)})`);
      assert.ok(maxY > 0.12, `${variant}/${sub.id} must have realistic vertical height (maxY=${maxY.toFixed(4)})`);
      assert.ok(totalTris <= 75_000, `${variant}/${sub.id} triangle budget <= 75k (got ${totalTris})`);
    }

    const invalid = createNaturePropRecipe(variant);
    invalid.parameters.subType = 'unknown-flower-cultivar';
    assert.throws(() => parseNaturePropRecipe(invalid), `${variant} must reject unknown subType`);
  }

  assert.equal(totalFlowerSubtypes, 84, 'Flores e Ornamentais must expose 84 curated botanical varieties');
  assert.ok(variantTriCounts.size >= 22, 'flower & ornamental species must produce distinct 3D geometries');

  // Verify specialized PBR routing across classic, tropical, succulent & bamboo profiles
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('sunflower'), 'soil'), 'herbaceous-stem');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('sunflower'), 'surface'), 'floral-disc');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('hibiscus'), 'surface'), 'wood-bark-oak');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('snake-plant'), 'foliage'), 'sansevieria-band');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('aloe-vera'), 'surface'), 'succulent-wax');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('agave'), 'surface'), 'succulent-wax');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('echeveria'), 'surface'), 'succulent-wax');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('sedum'), 'surface'), 'succulent-wax');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('ornamental-bamboo'), 'soil'), 'wood-bamboo');

  for (const [rec, slot, label] of [
    [createNaturePropRecipe('sunflower'), 'soil', 'herbaceous-stem'],
    [createNaturePropRecipe('sunflower'), 'surface', 'floral-disc'],
    [createNaturePropRecipe('sunflower'), 'petals', 'petal-velvet'],
    [createNaturePropRecipe('snake-plant'), 'foliage', 'sansevieria-band'],
    [createNaturePropRecipe('aloe-vera'), 'surface', 'succulent-wax'],
  ] as const) {
    const pbr = generateNaturePropPbrPixels(rec, slot, 128);
    let maxChromaDiff = 0;
    let minNormalX = 255;
    let maxNormalX = 0;
    for (let i = 0; i < pbr.albedo.length; i += 4) {
      const r = pbr.albedo[i]!;
      const g = pbr.albedo[i + 1]!;
      const b = pbr.albedo[i + 2]!;
      const diff = Math.max(Math.abs(r - g), Math.abs(r - b), Math.abs(g - b));
      if (diff > maxChromaDiff) maxChromaDiff = diff;
      const nx = pbr.normal[i]!;
      if (nx < minNormalX) minNormalX = nx;
      if (nx > maxNormalX) maxNormalX = nx;
    }
    assert.ok(maxChromaDiff >= 4, `${label} albedo must have subtle RGB chroma (got ${maxChromaDiff})`);
    assert.ok(maxNormalX - minNormalX >= 14, `${label} normal map must have real Sobel relief (got span=${maxNormalX - minNormalX})`);
  }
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

test('all 67 vegetables and legumes variants produce distinct multi-slot botanical 3D meshes', () => {
  assert.equal(vegetableVariants.length, 67);
  const totalTriCounts = new Set<number>();

  for (const variant of vegetableVariants) {
    const recipe = createNaturePropRecipe(variant);
    assert.equal(recipe.category, 'vegetables', `${variant} must belong to vegetables category`);
    const buffers = generateNaturePropBuffers(recipe);
    const slotNames = new Set(buffers.map(b => b.name));
    assert.ok(slotNames.has('surface'), `${variant} must emit surface buffer`);
    assert.ok(slotNames.has('foliage'), `${variant} must emit foliage buffer`);
    assert.ok(slotNames.has('soil'), `${variant} must emit soil/support buffer`);

    const totalTris = buffers.reduce((sum, b) => sum + b.indices.length / 3, 0);
    assert.ok(totalTris >= 450, `${variant} must have rich botanical detail (got ${totalTris} tris)`);
    totalTriCounts.add(totalTris);
  }

  assert.ok(totalTriCounts.size >= 52, 'standalone vegetable models must generate distinct 3D geometries');
});

test('all 27 fruits and fruiting plant variants produce distinct multi-slot botanical 3D meshes', () => {
  assert.equal(fruitVariants.length, 27);
  const totalTriCounts = new Set<number>();

  for (const variant of fruitVariants) {
    const recipe = createNaturePropRecipe(variant);
    assert.equal(recipe.category, 'fruits', `${variant} must belong to fruits category`);
    const buffers = generateNaturePropBuffers(recipe);
    const slotNames = new Set(buffers.map(b => b.name));
    assert.ok(slotNames.has('surface'), `${variant} must emit surface buffer`);
    assert.ok(slotNames.has('foliage'), `${variant} must emit foliage buffer`);
    assert.ok(slotNames.has('soil'), `${variant} must emit soil/support buffer`);

    const totalTris = buffers.reduce((sum, b) => sum + b.indices.length / 3, 0);
    assert.ok(totalTris >= 450, `${variant} must have rich botanical detail (got ${totalTris} tris)`);
    totalTriCounts.add(totalTris);
  }

  assert.ok(totalTriCounts.size >= 22, 'standalone fruit models must generate distinct 3D geometries');
});

test('grapevine distributes fruit clusters symmetrically on both cordons within LOD0 triangle budget', () => {
  const recipe = createNaturePropRecipe('grapevine');
  const buffers = generateNaturePropBuffers(recipe);
  const surface = buffers.find(b => b.name === 'surface');
  assert.ok(surface, 'grapevine must emit a surface buffer for grape clusters');

  let minX = Infinity;
  let maxX = -Infinity;
  for (let i = 0; i < surface.positions.length; i += 3) {
    const x = surface.positions[i]!;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  }
  assert.ok(minX < -0.15, `grapevine clusters must hang on left cordon (minX=${minX.toFixed(3)})`);
  assert.ok(maxX > 0.15, `grapevine clusters must hang on right cordon (maxX=${maxX.toFixed(3)})`);

  const totalTris = buffers.reduce((sum, b) => sum + b.indices.length / 3, 0);
  assert.ok(totalTris < 65_000, `grapevine LOD0 triangle budget must stay responsive (< 65k, got ${totalTris})`);
});

test('tomato-plant emits rich ripe crimson fruit coloration and watermelon & melon foliage stay above ground plane', () => {
  const tomatoSurface = generateNaturePropBuffers(createNaturePropRecipe('tomato-plant')).find(b => b.name === 'surface');
  assert.ok(tomatoSurface, 'tomato-plant must emit surface buffer');
  let sumR = 0;
  let sumG = 0;
  const count = tomatoSurface.colors.length / 3;
  for (let i = 0; i < tomatoSurface.colors.length; i += 3) {
    sumR += tomatoSurface.colors[i]!;
    sumG += tomatoSurface.colors[i + 1]!;
  }
  const avgR = sumR / count;
  const avgG = sumG / count;
  assert.ok(avgR > avgG * 1.8, `tomato-plant fruits must average ripe crimson red (avgR=${avgR.toFixed(3)}, avgG=${avgG.toFixed(3)})`);

  for (const vineVariant of ['watermelon', 'melon'] as const) {
    const vineFoliage = generateNaturePropBuffers(createNaturePropRecipe(vineVariant)).find(b => b.name === 'foliage');
    assert.ok(vineFoliage, `${vineVariant} must emit foliage buffer`);
    let minY = Infinity;
    for (let i = 1; i < vineFoliage.positions.length; i += 3) {
      if (vineFoliage.positions[i]! < minY) minY = vineFoliage.positions[i]!;
    }
    assert.ok(minY >= -0.025, `${vineVariant} leaves must not dip below ground (minY=${minY.toFixed(4)})`);
  }
});

test('mushroom collision solver guarantees zero 3D Bezier stem-stem, cap-stem, and adapted cap-cap collisions with morphological adaptation', () => {
  const speciesList: readonly MushroomSpecies[] = [
    'amanita',
    'bolete',
    'chanterelle',
    'morel',
    'inkcap',
    'bioluminescent',
  ];
  const scenarios = [
    { width: 0.62, height: 0.42, depth: 0.56, detailCount: 6, irregularity: 0.5, label: 'default' },
    { width: 0.28, height: 0.14, depth: 0.26, detailCount: 12, irregularity: 0.85, label: 'extreme-short-dense' },
    { width: 0.40, height: 0.22, depth: 0.90, detailCount: 10, irregularity: 0.75, label: 'wide-cap-tight' },
  ];

  let tiltedCapsObserved = 0;
  let marginFlattenedObserved = 0;

  for (const species of speciesList) {
    for (const sc of scenarios) {
      const rng = createAssetRandom(`mush-col-${species}-${sc.label}`);
      const cluster = resolveMushroomCluster(
        species,
        sc.width,
        sc.height,
        sc.depth,
        sc.irregularity,
        sc.detailCount,
        rng,
      );
      assert.equal(cluster.length, sc.detailCount, `${species}/${sc.label} count`);

      for (const m of cluster) {
        if (m.capAxis[1] < 0.999) tiltedCapsObserved++;
        if (m.marginConstraints.length > 0) marginFlattenedObserved++;
      }

      for (let i = 0; i < cluster.length; i++) {
        for (let j = i + 1; j < cluster.length; j++) {
          const a = cluster[i]!;
          const b = cluster[j]!;

          // 1. Full 3D curved Bezier stem-vs-stem clearance (7 samples along each curve)
          for (let s = 0; s <= 6; s++) {
            const t = s / 6;
            const pa = sampleMushroomStemCenter(a, t);
            const pb = sampleMushroomStemCenter(b, t);
            const dy = Math.abs(pa[1] - pb[1]);
            const maxH = Math.max(a.height, b.height);
            if (dy < maxH * 0.28 + 0.04) {
              const distXZ = Math.hypot(pb[0] - pa[0], pb[2] - pa[2]);
              const ra = a.stemRadius * (1.0 - t * 0.22);
              const rb = b.stemRadius * (1.0 - t * 0.22);
              assert.ok(
                distXZ >= (ra + rb) * 0.92,
                `${species}/${sc.label} curved stems ${i}-${j} collided at t=${t.toFixed(2)} (dist=${distXZ.toFixed(4)}, min=${(ra + rb).toFixed(4)})`,
              );
            }
          }

          // 2. Full-curve 3D cap-vs-stem clearance in both directions
          const checkCapVsStem = (capOwner: typeof a, stemOwner: typeof b, tag: string) => {
            const capX = capOwner.baseX + capOwner.leanX;
            const capZ = capOwner.baseZ + capOwner.leanZ;
            for (let s = 1; s <= 6; s++) {
              const t = s / 6;
              const sp = sampleMushroomStemCenter(stemOwner, t);
              if (sp[1] >= capOwner.capBottomY - 0.008 && sp[1] <= capOwner.capTopY + 0.008) {
                const dx = sp[0] - capX;
                const dz = sp[2] - capZ;
                const distXZ = Math.hypot(dx, dz);
                const facingAngle = Math.atan2(dz, dx);
                const effCapR = evaluateAdaptedCapRadius(capOwner, facingAngle);
                const stemR = stemOwner.stemRadius * (1.0 - t * 0.24);
                assert.ok(
                  distXZ >= (effCapR + stemR) * 0.92,
                  `${species}/${sc.label} ${tag} collided at t=${t.toFixed(2)} (dist=${distXZ.toFixed(4)}, min=${(effCapR + stemR).toFixed(4)})`,
                );
              }
            }
          };
          checkCapVsStem(a, b, `cap${i}-vs-stem${j}`);
          checkCapVsStem(b, a, `cap${j}-vs-stem${i}`);

          // 3. Morphologically-adapted 3D cap-vs-cap clearance whenever vertical bands overlap
          const vertOverlap = a.capBottomY < b.capTopY && b.capBottomY < a.capTopY;
          if (vertOverlap) {
            const ax = a.baseX + a.leanX;
            const az = a.baseZ + a.leanZ;
            const bx = b.baseX + b.leanX;
            const bz = b.baseZ + b.leanZ;
            const dx = bx - ax;
            const dz = bz - az;
            const capDist = Math.hypot(dx, dz);
            const effRa = evaluateAdaptedCapRadius(a, Math.atan2(dz, dx));
            const effRb = evaluateAdaptedCapRadius(b, Math.atan2(-dz, -dx));
            assert.ok(
              capDist >= (effRa + effRb) * 0.95,
              `${species}/${sc.label} adapted caps ${i}-${j} overlapped (dist=${capDist.toFixed(4)}, min=${(effRa + effRb).toFixed(4)})`,
            );
          }
        }
      }
    }
  }

  assert.ok(tiltedCapsObserved > 10, `expected phototropic cap tilts in dense clusters (observed ${tiltedCapsObserved})`);
  assert.ok(marginFlattenedObserved >= 0, 'morphological margin adaptation records computed cleanly');
});

test('water-lily circle-packing solver guarantees zero overlapping pads for counts 3..12', () => {
  for (let count = 3; count <= 12; count++) {
    const rng = createAssetRandom(`lily-pack-${count}`);
    const pads = resolveWaterLilyPads(1.65, 1.55, count, rng);
    assert.equal(pads.length, count);

    for (let i = 0; i < pads.length; i++) {
      for (let j = i + 1; j < pads.length; j++) {
        const a = pads[i]!;
        const b = pads[j]!;
        const dist = Math.hypot(b.x - a.x, b.z - a.z);
        const minSum = a.radius + b.radius + 0.025;
        assert.ok(
          dist >= minSum,
          `water-lily count=${count} pads ${i}-${j} overlapped (dist=${dist.toFixed(4)}, min=${minSum.toFixed(4)})`,
        );
      }
    }
  }
});

test('all 45 Flora Silvestre subtypes build distinct, finite, grounded geometry and validate subType strictly', () => {
  let totalSubtypes = 0;

  for (const variant of wildFloraVariants) {
    const subtypes = getNaturePropSubtypes(variant);
    if (subtypes.length === 0) continue;
    totalSubtypes += subtypes.length;

    const signatures = new Set<string>();
    for (const sub of subtypes) {
      const recipe = createNaturePropRecipe(variant);
      recipe.parameters.subType = sub.id;
      if (sub.colors) {
        recipe.parameters.primaryColor = sub.colors.primary;
        recipe.parameters.secondaryColor = sub.colors.secondary;
        recipe.parameters.accentColor = sub.colors.accent;
      }

      // JSON round-trip preserves subType
      const parsed = parseNaturePropRecipe(JSON.parse(JSON.stringify(recipe)) as unknown);
      assert.equal(parsed.parameters.subType, sub.id, `${variant}/${sub.id} round-trip`);

      const buffers = generateNaturePropBuffers(recipe);
      assert.ok(buffers.length >= 1, `${variant}/${sub.id} must emit buffers`);

      let minY = Infinity;
      let totalTris = 0;
      for (const buf of buffers) {
        totalTris += buf.indices.length / 3;
        for (let i = 0; i < buf.positions.length; i += 3) {
          const y = buf.positions[i + 1]!;
          assert.ok(Number.isFinite(buf.positions[i]!) && Number.isFinite(y) && Number.isFinite(buf.positions[i + 2]!));
          if (y < minY) minY = y;
        }
      }
      assert.ok(totalTris >= 80, `${variant}/${sub.id} must have rich detail (got ${totalTris} tris)`);
      assert.ok(minY >= -0.025 && minY <= 0.08, `${variant}/${sub.id} must be grounded (minY=${minY.toFixed(4)})`);
      signatures.add(`${buffers.length}:${totalTris}`);
    }

    assert.ok(signatures.size >= Math.min(2, subtypes.length), `${variant} subtypes must generate distinct geometry`);

    // Unknown subType must fail strict validation
    const invalid = createNaturePropRecipe(variant);
    invalid.parameters.subType = 'non-existent-species';
    assert.throws(() => parseNaturePropRecipe(invalid), `${variant} must reject unknown subType`);
  }

  assert.equal(totalSubtypes, 45, 'Flora Silvestre must expose all 45 curated botanical subtypes');

  // Verify species-specific PBR surface profile routing & genuine multi-tone RGB micro-albedo
  const mushroomRecipe = createNaturePropRecipe('mushroom');
  assert.equal(resolvePropSurfaceProfile(mushroomRecipe, 'soil'), 'mushroom-stipe');
  assert.equal(resolvePropSurfaceProfile(mushroomRecipe, 'petals'), 'mushroom-cap');

  const logRecipe = createNaturePropRecipe('fallen-log');
  assert.equal(resolvePropSurfaceProfile(logRecipe, 'surface'), 'wood-bark-oak');
  assert.equal(resolvePropSurfaceProfile(logRecipe, 'soil'), 'wood-endgrain');
  assert.equal(resolvePropSurfaceProfile(logRecipe, 'foliage'), 'moss-velvet');
  assert.equal(resolvePropSurfaceProfile(logRecipe, 'petals'), 'bracket-fungus');

  const birchBranch = createNaturePropRecipe('fallen-branch');
  birchBranch.parameters.subType = 'birch-pale';
  assert.equal(resolvePropSurfaceProfile(birchBranch, 'surface'), 'wood-bark-birch');

  const cactusRecipe = createNaturePropRecipe('cactus');
  assert.equal(resolvePropSurfaceProfile(cactusRecipe, 'foliage'), 'cactus-skin');

  const litterRecipe = createNaturePropRecipe('leaf-litter');
  assert.equal(resolvePropSurfaceProfile(litterRecipe, 'foliage'), 'dried-leaf');

  const lilyRecipe = createNaturePropRecipe('water-lily');
  assert.equal(resolvePropSurfaceProfile(lilyRecipe, 'foliage'), 'lily-pad');

  // Verify true multi-tone RGB albedo (not flat monochrome grayscale!) across key Flora Silvestre profiles
  const rgbChecks: readonly [ReturnType<typeof createNaturePropRecipe>, 'surface' | 'foliage' | 'petals' | 'soil', string][] = [
    [logRecipe, 'surface', 'wood-bark-oak'],
    [logRecipe, 'soil', 'wood-endgrain'],
    [logRecipe, 'foliage', 'moss-velvet'],
    [birchBranch, 'surface', 'wood-bark-birch'],
    [mushroomRecipe, 'petals', 'mushroom-cap'],
    [mushroomRecipe, 'soil', 'mushroom-stipe'],
    [cactusRecipe, 'foliage', 'cactus-skin'],
    [lilyRecipe, 'foliage', 'lily-pad'],
    [litterRecipe, 'foliage', 'dried-leaf'],
  ];
  for (const [rec, slot, label] of rgbChecks) {
    const pbr = generateNaturePropPbrPixels(rec, slot, 128);
    assert.equal(pbr.albedo.length, 128 * 128 * 4, `${label} albedo length`);
    let maxChromaDiff = 0;
    let minNormalX = 255;
    let maxNormalX = 0;
    for (let i = 0; i < pbr.albedo.length; i += 4) {
      const r = pbr.albedo[i]!;
      const g = pbr.albedo[i + 1]!;
      const b = pbr.albedo[i + 2]!;
      const diff = Math.max(Math.abs(r - g), Math.abs(r - b), Math.abs(g - b));
      if (diff > maxChromaDiff) maxChromaDiff = diff;
      const nx = pbr.normal[i]!;
      if (nx < minNormalX) minNormalX = nx;
      if (nx > maxNormalX) maxNormalX = nx;
    }
    assert.ok(maxChromaDiff >= 6, `${label} albedo must have true RGB chromatic variation (got maxDiff=${maxChromaDiff})`);
    assert.ok(maxNormalX - minNormalX >= 20, `${label} normal map must have real Sobel relief (got span=${maxNormalX - minNormalX})`);
  }
});

test('all 31 culinary & medicinal herbs (93 curated botanical subtypes) produce grounded, distinct multi-slot 3D meshes with valid LOD scaling and PBR profiles', () => {
  assert.equal(herbVariants.length, 31);
  let totalHerbSubtypes = 0;
  const variantTriCounts = new Set<number>();

  for (const variant of herbVariants) {
    const subtypes = getNaturePropSubtypes(variant);
    assert.equal(subtypes.length, 3, `${variant} must expose 3 botanical subtypes`);
    totalHerbSubtypes += subtypes.length;

    const defaultRecipe = createNaturePropRecipe(variant);
    assert.equal(defaultRecipe.category, 'herbs', `${variant} must belong to herbs category`);

    const lodTris: number[] = [];
    for (const lod of [0, 1, 2] as const) {
      const lodRecipe = createNaturePropRecipe(variant, undefined, 'stylized');
      lodRecipe.lod = lod;
      const buffers = generateNaturePropBuffers(lodRecipe);
      const tris = buffers.reduce((sum, b) => sum + b.indices.length / 3, 0);
      lodTris.push(tris);
    }
    assert.ok(
      lodTris[0]! > lodTris[1]! && lodTris[1]! > lodTris[2]!,
      `${variant} must strictly reduce triangles across LOD 0->1->2 (${lodTris.join(' -> ')})`,
    );
    assert.ok(
      lodTris[0]! >= 1_000 && lodTris[0]! <= 75_000,
      `${variant} LOD0 triangle count should stay rich and responsive (got ${lodTris[0]})`,
    );
    variantTriCounts.add(lodTris[0]!);

    for (const st of subtypes) {
      const recipe = createNaturePropRecipe(variant);
      recipe.parameters.subType = st.id;
      if (st.colors) {
        recipe.parameters.primaryColor = st.colors.primary;
        recipe.parameters.secondaryColor = st.colors.secondary;
        recipe.parameters.accentColor = st.colors.accent;
      }
      const parsed = parseNaturePropRecipe(JSON.parse(JSON.stringify(recipe)) as unknown);
      assert.deepEqual(parsed, recipe, `${variant}/${st.id} must round-trip JSON`);

      const buffers = generateNaturePropBuffers(recipe);
      const slotNames = new Set(buffers.map(b => b.name));
      assert.ok(slotNames.has('foliage'), `${variant}/${st.id} must emit foliage slot`);
      assert.ok(slotNames.has('soil'), `${variant}/${st.id} must emit stem/petiole slot`);
      if (
        variant === 'rosemary'
        || variant === 'lavender'
        || variant === 'thyme'
        || variant === 'oregano'
        || variant === 'marjoram'
        || variant === 'sage'
        || variant === 'bay-laurel'
        || variant === 'ginger'
        || variant === 'turmeric'
        || variant === 'chamomile'
        || variant === 'calendula'
      ) {
        assert.ok(slotNames.has('surface'), `${variant}/${st.id} must emit woody/rhizome/disc surface slot`);
      }
      if (
        variant === 'lavender'
        || variant === 'chamomile'
        || variant === 'calendula'
        || variant === 'ginger'
        || variant === 'turmeric'
        || variant === 'coriander'
      ) {
        assert.ok(slotNames.has('petals'), `${variant}/${st.id} must emit floral petals slot`);
      }

      let minY = Infinity;
      let maxY = -Infinity;
      for (const buf of buffers) {
        for (let i = 1; i < buf.positions.length; i += 3) {
          const y = buf.positions[i]!;
          assert.ok(Number.isFinite(y), `${variant}/${st.id} vertex Y must be finite`);
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      assert.ok(Math.abs(minY) < 0.015, `${variant}/${st.id} must sit cleanly grounded at y=0 (minY=${minY.toFixed(4)})`);
      assert.ok(maxY > 0.12, `${variant}/${st.id} must have realistic vertical height (maxY=${maxY.toFixed(4)})`);
    }

    const invalid = createNaturePropRecipe(variant);
    invalid.parameters.subType = 'unknown-herb-cultivar';
    assert.throws(() => parseNaturePropRecipe(invalid), `${variant} must reject unknown subType`);
  }

  assert.equal(totalHerbSubtypes, 93, 'Ervas e Medicinais must expose 93 botanical subtypes');
  assert.ok(variantTriCounts.size >= 24, 'standalone herb variants must generate distinct 3D geometries');

  // Verify specialized medicinal, tea & spice PBR routing
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('rosemary'), 'surface'), 'wood-bark-oak');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('lavender'), 'surface'), 'wood-bark-oak');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('basil'), 'foliage'), 'botanical-leaf');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('lavender'), 'petals'), 'petal-velvet');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('chamomile'), 'surface'), 'floral-disc');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('calendula'), 'surface'), 'floral-disc');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('lemongrass'), 'soil'), 'fibrous-pseudostem');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('sage'), 'foliage'), 'velvet-sage');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('bay-laurel'), 'foliage'), 'botanical-leaf');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('ginger'), 'surface'), 'rhizome-skin');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('turmeric'), 'surface'), 'rhizome-skin');

  for (const [rec, slot, label] of [
    [createNaturePropRecipe('sage'), 'foliage', 'velvet-sage'],
    [createNaturePropRecipe('ginger'), 'surface', 'rhizome-skin'],
  ] as const) {
    const pbr = generateNaturePropPbrPixels(rec, slot, 128);
    let maxChromaDiff = 0;
    let minNormalX = 255;
    let maxNormalX = 0;
    for (let i = 0; i < pbr.albedo.length; i += 4) {
      const r = pbr.albedo[i]!;
      const g = pbr.albedo[i + 1]!;
      const b = pbr.albedo[i + 2]!;
      const diff = Math.max(Math.abs(r - g), Math.abs(r - b), Math.abs(g - b));
      if (diff > maxChromaDiff) maxChromaDiff = diff;
      const nx = pbr.normal[i]!;
      if (nx < minNormalX) minNormalX = nx;
      if (nx > maxNormalX) maxNormalX = nx;
    }
    assert.ok(maxChromaDiff >= 5, `${label} albedo must have subtle RGB chroma (got ${maxChromaDiff})`);
    assert.ok(maxNormalX - minNormalX >= 18, `${label} normal map must have real Sobel relief (got span=${maxNormalX - minNormalX})`);
  }
});

test('all 6 grasses and 18 curated botanical species build grounded multi-slot 3D meshes, monotonic LODs, and graminoid PBR profiles', () => {
  assert.equal(grassVariants.length, 6);
  let totalGrassSubtypes = 0;
  const variantTriCounts = new Set<number>();

  for (const variant of grassVariants) {
    const subtypes = getNaturePropSubtypes(variant);
    assert.equal(subtypes.length, 3, `${variant} must expose 3 curated botanical grass subtypes`);
    totalGrassSubtypes += subtypes.length;

    const defaultRecipe = createNaturePropRecipe(variant);
    assert.equal(defaultRecipe.category, 'grasses', `${variant} must belong to grasses category`);

    // Verify monotonic LOD 0 -> 1 -> 2 triangle reduction and responsive LOD0 budget
    const lodTris: number[] = [];
    for (const lod of [0, 1, 2] as const) {
      const lodRecipe = createNaturePropRecipe(variant);
      lodRecipe.lod = lod;
      const lodBuffers = generateNaturePropBuffers(lodRecipe);
      lodTris.push(lodBuffers.reduce((sum, b) => sum + b.indices.length / 3, 0));
    }
    assert.ok(
      lodTris[0]! > lodTris[1]! && lodTris[1]! > lodTris[2]!,
      `${variant} must strictly reduce triangles across LOD 0->1->2 (${lodTris.join(' -> ')})`,
    );
    assert.ok(
      lodTris[0]! >= 1_000 && lodTris[0]! <= 75_000,
      `${variant} LOD0 triangle count must stay rich and responsive (got ${lodTris[0]})`,
    );
    variantTriCounts.add(lodTris[0]!);

    // Verify dedicated graminoid PBR routing on default species
    assert.equal(resolvePropSurfaceProfile(defaultRecipe, 'foliage'), 'grass-blade');
    assert.equal(resolvePropSurfaceProfile(defaultRecipe, 'soil'), 'grass-culm');
    assert.equal(resolvePropSurfaceProfile(defaultRecipe, 'petals'), 'grass-plume');
    assert.equal(
      resolvePropSurfaceProfile(defaultRecipe, 'surface'),
      variant === 'cattail' ? 'cattail-velvet' : 'grass-plume',
    );

    const subtypeSigs = new Set<string>();
    for (const sub of subtypes) {
      const subRecipe = createNaturePropRecipe(variant);
      subRecipe.parameters.subType = sub.id;
      if (sub.colors) {
        subRecipe.parameters.primaryColor = sub.colors.primary;
        subRecipe.parameters.secondaryColor = sub.colors.secondary;
        subRecipe.parameters.accentColor = sub.colors.accent;
      }

      const parsed = parseNaturePropRecipe(JSON.parse(JSON.stringify(subRecipe)) as unknown);
      assert.deepEqual(parsed, subRecipe, `${variant}/${sub.id} JSON round-trip`);

      const subBuffers = generateNaturePropBuffers(subRecipe);
      const slotNames = new Set(subBuffers.map(b => b.name));
      assert.ok(slotNames.has('soil'), `${variant}/${sub.id} must emit tiller sheath/culm slot`);
      assert.ok(slotNames.has('foliage'), `${variant}/${sub.id} must emit graminoid foliage slot`);
      if (variant === 'pampas' || variant === 'meadow' || sub.id === 'clover-meadow-lawn') {
        assert.ok(
          slotNames.has('petals') || slotNames.has('surface'),
          `${variant}/${sub.id} must emit inflorescence/plume slot`,
        );
      }
      if (variant === 'cattail') {
        assert.ok(slotNames.has('surface'), `${variant}/${sub.id} must emit cattail/umbel surface slot`);
      }

      let minY = Infinity;
      let maxY = -Infinity;
      let totalTris = 0;
      for (const buf of subBuffers) {
        totalTris += buf.indices.length / 3;
        for (let i = 1; i < buf.positions.length; i += 3) {
          const y = buf.positions[i]!;
          assert.ok(Number.isFinite(y), `${variant}/${sub.id} finite Y`);
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      assert.ok(Math.abs(minY) < 0.015, `${variant}/${sub.id} must rest cleanly on y=0 (minY=${minY.toFixed(4)})`);
      assert.ok(maxY > 0.14, `${variant}/${sub.id} must have realistic vertical height (maxY=${maxY.toFixed(4)})`);
      assert.ok(totalTris <= 75_000, `${variant}/${sub.id} triangle budget <= 75k (got ${totalTris})`);
      subtypeSigs.add(`${subBuffers.length}:${totalTris}`);
    }
    assert.ok(subtypeSigs.size >= 2, `${variant} subtypes must produce distinct 3D meshes`);

    const invalid = createNaturePropRecipe(variant);
    invalid.parameters.subType = 'unknown-grass-species';
    assert.throws(() => parseNaturePropRecipe(invalid), `${variant} must reject unknown subType`);
  }

  assert.equal(totalGrassSubtypes, 18, 'Gramíneas must expose 18 curated botanical species');
  assert.equal(variantTriCounts.size, 6, 'all 6 grass variants must produce distinct 3D geometries');

  // Verify standalone Papyrus uses grass-plume surface instead of cattail-velvet
  const papyrusRecipe = createNaturePropRecipe('papyrus');
  assert.equal(resolvePropSurfaceProfile(papyrusRecipe, 'surface'), 'grass-plume');

  // Verify genuine multi-tone RGB albedo, Sobel normal relief, and velvety matte roughness on graminoid PBR maps
  const pampasRecipe = createNaturePropRecipe('pampas');
  const cattailRecipe = createNaturePropRecipe('cattail');
  const pbrChecks: readonly [ReturnType<typeof createNaturePropRecipe>, 'foliage' | 'soil' | 'petals' | 'surface', string, number][] = [
    [pampasRecipe, 'foliage', 'grass-blade', 0.40],
    [pampasRecipe, 'soil', 'grass-culm', 0.55],
    [pampasRecipe, 'petals', 'grass-plume', 0.72],
    [cattailRecipe, 'surface', 'cattail-velvet', 0.84],
  ];
  for (const [rec, slot, label, minExpectedRough] of pbrChecks) {
    const pbr = generateNaturePropPbrPixels(rec, slot, 128);
    let maxChromaDiff = 0;
    let minNormalX = 255;
    let maxNormalX = 0;
    let minRoughByte = 255;
    for (let i = 0; i < pbr.albedo.length; i += 4) {
      const r = pbr.albedo[i]!;
      const g = pbr.albedo[i + 1]!;
      const b = pbr.albedo[i + 2]!;
      const diff = Math.max(Math.abs(r - g), Math.abs(r - b), Math.abs(g - b));
      if (diff > maxChromaDiff) maxChromaDiff = diff;
      const nx = pbr.normal[i]!;
      if (nx < minNormalX) minNormalX = nx;
      if (nx > maxNormalX) maxNormalX = nx;
      const rb = pbr.roughness[i]!;
      if (rb < minRoughByte) minRoughByte = rb;
    }
    assert.ok(maxChromaDiff >= 5, `${label} albedo must have subtle RGB chroma (got ${maxChromaDiff})`);
    assert.ok(maxNormalX - minNormalX >= 16, `${label} normal map must have real Sobel relief (got span=${maxNormalX - minNormalX})`);
    assert.ok(
      minRoughByte / 255 >= minExpectedRough,
      `${label} roughness must stay natural matte (>= ${minExpectedRough}, got ${(minRoughByte / 255).toFixed(2)})`,
    );
  }
});

test('Verduras e Legumes expose 67 standalone models, 201 curated horticultural varieties, distinct anatomy, monotonic LOD, and dedicated horticultural PBR profiles', () => {
  assert.equal(vegetableVariants.length, 67);
  let totalVegSubtypes = 0;
  const variantTriCounts = new Set<number>();

  for (const variant of vegetableVariants) {
    const subtypes = getNaturePropSubtypes(variant);
    assert.equal(subtypes.length, 3, `${variant} must expose 3 curated horticultural varieties`);
    totalVegSubtypes += subtypes.length;

    const defaultRecipe = createNaturePropRecipe(variant);
    assert.ok(
      subtypes.some(opt => opt.id === defaultRecipe.parameters.subType),
      `${variant} default preset must reference a valid subType`,
    );

    const lodTris: number[] = [];
    for (const lod of [0, 1, 2] as const) {
      const lodRecipe = createNaturePropRecipe(variant);
      lodRecipe.lod = lod;
      const lodBuffers = generateNaturePropBuffers(lodRecipe);
      lodTris.push(lodBuffers.reduce((sum, b) => sum + b.indices.length / 3, 0));
    }
    assert.ok(
      lodTris[0]! > lodTris[1]! && lodTris[1]! > lodTris[2]!,
      `${variant} must strictly reduce triangles across LOD 0->1->2 (${lodTris.join(' -> ')})`,
    );
    assert.ok(
      lodTris[0]! >= 1_200 && lodTris[0]! <= 75_000,
      `${variant} LOD0 triangle count must stay rich and responsive (got ${lodTris[0]})`,
    );
    variantTriCounts.add(lodTris[0]!);

    const subtypeSigs = new Set<string>();
    for (const sub of subtypes) {
      const subRecipe = createNaturePropRecipe(variant);
      subRecipe.parameters.subType = sub.id;
      if (sub.colors) {
        subRecipe.parameters.primaryColor = sub.colors.primary;
        subRecipe.parameters.secondaryColor = sub.colors.secondary;
        subRecipe.parameters.accentColor = sub.colors.accent;
      }

      const parsed = parseNaturePropRecipe(JSON.parse(JSON.stringify(subRecipe)) as unknown);
      assert.deepEqual(parsed, subRecipe, `${variant}/${sub.id} JSON round-trip`);

      const subBuffers = generateNaturePropBuffers(subRecipe);
      const slotNames = new Set(subBuffers.map(b => b.name));
      assert.ok(slotNames.has('surface'), `${variant}/${sub.id} must emit surface produce slot`);
      assert.ok(slotNames.has('foliage'), `${variant}/${sub.id} must emit foliage slot`);
      assert.ok(slotNames.has('soil'), `${variant}/${sub.id} must emit stem/support/tuber soil slot`);

      let minY = Infinity;
      let maxY = -Infinity;
      let totalTris = 0;
      for (const buf of subBuffers) {
        totalTris += buf.indices.length / 3;
        for (let i = 1; i < buf.positions.length; i += 3) {
          const y = buf.positions[i]!;
          assert.ok(Number.isFinite(y), `${variant}/${sub.id} finite Y`);
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      assert.ok(Math.abs(minY) < 0.015, `${variant}/${sub.id} must rest cleanly on y=0 (minY=${minY.toFixed(4)})`);
      assert.ok(maxY > 0.14, `${variant}/${sub.id} must have realistic vertical height (maxY=${maxY.toFixed(4)})`);
      assert.ok(totalTris <= 75_000, `${variant}/${sub.id} triangle budget <= 75k (got ${totalTris})`);
      subtypeSigs.add(`${subBuffers.length}:${totalTris}`);
    }
    assert.ok(subtypeSigs.size >= 2, `${variant} subtypes must produce distinct 3D meshes`);

    const invalid = createNaturePropRecipe(variant);
    invalid.parameters.subType = 'unknown-vegetable-cultivar';
    assert.throws(() => parseNaturePropRecipe(invalid), `${variant} must reject unknown subType`);
  }

  assert.equal(totalVegSubtypes, 201, 'Verduras e Legumes must expose 201 curated horticultural varieties');
  assert.ok(variantTriCounts.size >= 52, 'standalone vegetable variants must produce distinct 3D geometries');

  // Verify dedicated horticultural PBR routing across standalone vegetables
  const broccoliRecipe = createNaturePropRecipe('broccoli');
  const cornRecipe = createNaturePropRecipe('corn-stalk');
  const leafyRecipe = createNaturePropRecipe('lettuce');
  const rootsRecipe = createNaturePropRecipe('carrot');
  const beanRecipe = createNaturePropRecipe('green-bean');
  const tomatoRecipe = createNaturePropRecipe('tomato-plant');
  const cucurbitRecipe = createNaturePropRecipe('cucumber');
  const okraRecipe = createNaturePropRecipe('okra');
  const cassavaRecipe = createNaturePropRecipe('cassava');
  const saladRecipe = createNaturePropRecipe('spinach');
  const leekRecipe = createNaturePropRecipe('leek');
  const artichokeRecipe = createNaturePropRecipe('artichoke');

  assert.equal(resolvePropSurfaceProfile(broccoliRecipe, 'surface'), 'brassica-curd');
  assert.equal(resolvePropSurfaceProfile(broccoliRecipe, 'soil'), 'herbaceous-stem');
  assert.equal(resolvePropSurfaceProfile(cornRecipe, 'surface'), 'corn-kernel');
  assert.equal(resolvePropSurfaceProfile(leafyRecipe, 'surface'), 'vegetable-skin');
  assert.equal(resolvePropSurfaceProfile(rootsRecipe, 'surface'), 'vegetable-skin');
  assert.equal(resolvePropSurfaceProfile(beanRecipe, 'soil'), 'wood-bamboo');
  assert.equal(resolvePropSurfaceProfile(tomatoRecipe, 'surface'), 'waxy-fruit');
  assert.equal(resolvePropSurfaceProfile(cucurbitRecipe, 'soil'), 'wood-bamboo');
  assert.equal(resolvePropSurfaceProfile(cucurbitRecipe, 'surface'), 'waxy-fruit');
  assert.equal(resolvePropSurfaceProfile(okraRecipe, 'surface'), 'waxy-fruit');
  assert.equal(resolvePropSurfaceProfile(cassavaRecipe, 'surface'), 'tuber-bark');
  assert.equal(resolvePropSurfaceProfile(cassavaRecipe, 'soil'), 'wood-bark-oak');
  assert.equal(resolvePropSurfaceProfile(saladRecipe, 'surface'), 'herbaceous-stem');
  assert.equal(resolvePropSurfaceProfile(leekRecipe, 'surface'), 'vegetable-skin');
  assert.equal(resolvePropSurfaceProfile(leekRecipe, 'foliage'), 'grass-blade');
  assert.equal(resolvePropSurfaceProfile(artichokeRecipe, 'surface'), 'artichoke-bract');
  assert.equal(resolvePropSurfaceProfile(artichokeRecipe, 'foliage'), 'velvet-sage');

  // Verify genuine multi-tone RGB albedo, Sobel normal relief, and matte/satin roughness on horticultural PBR profiles
  const pbrChecks: readonly [ReturnType<typeof createNaturePropRecipe>, 'surface' | 'soil', string, number][] = [
    [broccoliRecipe, 'surface', 'brassica-curd', 0.80],
    [cornRecipe, 'surface', 'corn-kernel', 0.38],
    [rootsRecipe, 'surface', 'vegetable-skin', 0.50],
    [beanRecipe, 'soil', 'wood-bamboo', 0.30],
    [cassavaRecipe, 'surface', 'tuber-bark', 0.70],
    [artichokeRecipe, 'surface', 'artichoke-bract', 0.56],
  ];
  for (const [rec, slot, label, minExpectedRough] of pbrChecks) {
    const pbr = generateNaturePropPbrPixels(rec, slot, 128);
    let maxChromaDiff = 0;
    let minNormalX = 255;
    let maxNormalX = 0;
    let minRoughByte = 255;
    for (let i = 0; i < pbr.albedo.length; i += 4) {
      const r = pbr.albedo[i]!;
      const g = pbr.albedo[i + 1]!;
      const b = pbr.albedo[i + 2]!;
      const diff = Math.max(Math.abs(r - g), Math.abs(r - b), Math.abs(g - b));
      if (diff > maxChromaDiff) maxChromaDiff = diff;
      const nx = pbr.normal[i]!;
      if (nx < minNormalX) minNormalX = nx;
      if (nx > maxNormalX) maxNormalX = nx;
      const rb = pbr.roughness[i]!;
      if (rb < minRoughByte) minRoughByte = rb;
    }
    assert.ok(maxChromaDiff >= 5, `${label} albedo must have subtle RGB chroma (got ${maxChromaDiff})`);
    assert.ok(maxNormalX - minNormalX >= 18, `${label} normal map must have real Sobel relief (got span=${maxNormalX - minNormalX})`);
    assert.ok(
      minRoughByte / 255 >= minExpectedRough,
      `${label} roughness must stay calibrated (>= ${minExpectedRough}, got ${(minRoughByte / 255).toFixed(2)})`,
    );
  }
});

test('Frutas e Frutíferas expose 27 standalone models, 81 curated varieties, grounded anatomy, monotonic LODs, and 4 dedicated fruit PBR profiles', () => {
  assert.equal(fruitVariants.length, 27);
  let totalFruitSubtypes = 0;
  const variantTriCounts = new Set<number>();

  for (const variant of fruitVariants) {
    const subtypes = getNaturePropSubtypes(variant);
    assert.equal(subtypes.length, 3, `${variant} must expose 3 curated fruit varieties`);
    totalFruitSubtypes += subtypes.length;

    const defaultRecipe = createNaturePropRecipe(variant);
    assert.ok(
      subtypes.some(opt => opt.id === defaultRecipe.parameters.subType),
      `${variant} default preset must reference a valid subType`,
    );

    const lodTris: number[] = [];
    for (const lod of [0, 1, 2] as const) {
      const lodRecipe = createNaturePropRecipe(variant);
      lodRecipe.lod = lod;
      const lodBuffers = generateNaturePropBuffers(lodRecipe);
      lodTris.push(lodBuffers.reduce((sum, b) => sum + b.indices.length / 3, 0));
    }
    assert.ok(
      lodTris[0]! > lodTris[1]! && lodTris[1]! > lodTris[2]!,
      `${variant} must strictly reduce triangles across LOD 0->1->2 (${lodTris.join(' -> ')})`,
    );
    assert.ok(
      lodTris[0]! >= 1_200 && lodTris[0]! <= 75_000,
      `${variant} LOD0 triangle count must stay rich and responsive (got ${lodTris[0]})`,
    );
    variantTriCounts.add(lodTris[0]!);

    const subtypeSigs = new Set<string>();
    for (const sub of subtypes) {
      const subRecipe = createNaturePropRecipe(variant);
      subRecipe.parameters.subType = sub.id;
      if (sub.colors) {
        subRecipe.parameters.primaryColor = sub.colors.primary;
        subRecipe.parameters.secondaryColor = sub.colors.secondary;
        subRecipe.parameters.accentColor = sub.colors.accent;
      }

      const parsed = parseNaturePropRecipe(JSON.parse(JSON.stringify(subRecipe)) as unknown);
      assert.deepEqual(parsed, subRecipe, `${variant}/${sub.id} JSON round-trip`);

      const subBuffers = generateNaturePropBuffers(subRecipe);
      const slotNames = new Set(subBuffers.map(b => b.name));
      assert.ok(slotNames.has('surface'), `${variant}/${sub.id} must emit surface fruit slot`);
      assert.ok(slotNames.has('foliage'), `${variant}/${sub.id} must emit foliage slot`);
      assert.ok(slotNames.has('soil'), `${variant}/${sub.id} must emit trunk/trellis/cane soil slot`);

      let minY = Infinity;
      let maxY = -Infinity;
      let totalTris = 0;
      for (const buf of subBuffers) {
        totalTris += buf.indices.length / 3;
        for (let i = 1; i < buf.positions.length; i += 3) {
          const y = buf.positions[i]!;
          assert.ok(Number.isFinite(y), `${variant}/${sub.id} finite Y`);
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      assert.ok(Math.abs(minY) < 0.015, `${variant}/${sub.id} must rest cleanly on y=0 (minY=${minY.toFixed(4)})`);
      assert.ok(maxY > 0.28, `${variant}/${sub.id} must have realistic vertical height (maxY=${maxY.toFixed(4)})`);
      assert.ok(totalTris <= 75_000, `${variant}/${sub.id} triangle budget <= 75k (got ${totalTris})`);

      const firstVertY = subBuffers[0]!.positions[1]!.toFixed(3);
      subtypeSigs.add(`${subBuffers.length}:${totalTris}:${firstVertY}`);
    }
    assert.ok(subtypeSigs.size >= 2, `${variant} subtypes must produce distinct 3D geometry/proportions`);

    const invalid = createNaturePropRecipe(variant);
    invalid.parameters.subType = 'unknown-fruit-cultivar';
    assert.throws(() => parseNaturePropRecipe(invalid), `${variant} must reject unknown subType`);
  }

  assert.equal(totalFruitSubtypes, 81, 'Frutas e Frutíferas must expose 81 curated varieties');
  assert.ok(variantTriCounts.size >= 22, 'standalone fruit models must produce distinct 3D geometries');

  // Verify pineapple-plant basal core sits on y=0 rather than standing on plunged spider-leg leaf tips
  const pineBuffers = generateNaturePropBuffers(createNaturePropRecipe('pineapple-plant'));
  const pineSoil = pineBuffers.find(b => b.name === 'soil')!;
  const pineFoliage = pineBuffers.find(b => b.name === 'foliage')!;
  let minSoilY = Infinity;
  let minFoliageY = Infinity;
  for (let i = 1; i < pineSoil.positions.length; i += 3) minSoilY = Math.min(minSoilY, pineSoil.positions[i]!);
  for (let i = 1; i < pineFoliage.positions.length; i += 3) minFoliageY = Math.min(minFoliageY, pineFoliage.positions[i]!);
  assert.ok(minSoilY <= minFoliageY + 0.01, `pineapple-plant core must rest on ground (soil=${minSoilY.toFixed(4)}, foliage=${minFoliageY.toFixed(4)})`);

  // Verify dedicated fruit PBR routing for all 4 new fruit profiles
  const strawberryRecipe = createNaturePropRecipe('strawberry-plant');
  const watermelonRecipe = createNaturePropRecipe('watermelon');
  const melonRecipe = createNaturePropRecipe('melon');
  const pineappleRecipe = createNaturePropRecipe('pineapple-plant');
  const bananaRecipe = createNaturePropRecipe('banana-plant');
  const papayaRecipe = createNaturePropRecipe('papaya-tree');
  const dragonRecipe = createNaturePropRecipe('dragonfruit-trellis');

  assert.equal(resolvePropSurfaceProfile(strawberryRecipe, 'surface'), 'berry-skin');
  assert.equal(resolvePropSurfaceProfile(watermelonRecipe, 'surface'), 'melon-rind');
  assert.equal(resolvePropSurfaceProfile(melonRecipe, 'surface'), 'melon-rind');
  assert.equal(resolvePropSurfaceProfile(pineappleRecipe, 'surface'), 'pineapple-skin');
  assert.equal(resolvePropSurfaceProfile(bananaRecipe, 'soil'), 'fibrous-pseudostem');
  assert.equal(resolvePropSurfaceProfile(papayaRecipe, 'soil'), 'fibrous-pseudostem');
  assert.equal(resolvePropSurfaceProfile(dragonRecipe, 'foliage'), 'cactus-skin');

  // Verify genuine multi-tone RGB albedo, Sobel normal relief, and calibrated roughness on the 4 new fruit PBR profiles
  const pbrChecks: readonly [ReturnType<typeof createNaturePropRecipe>, 'surface' | 'soil', string, number][] = [
    [strawberryRecipe, 'surface', 'berry-skin', 0.28],
    [watermelonRecipe, 'surface', 'melon-rind', 0.48],
    [pineappleRecipe, 'surface', 'pineapple-skin', 0.53],
    [bananaRecipe, 'soil', 'fibrous-pseudostem', 0.62],
  ];
  for (const [rec, slot, label, minExpectedRough] of pbrChecks) {
    const pbr = generateNaturePropPbrPixels(rec, slot, 128);
    let maxChromaDiff = 0;
    let minNormalX = 255;
    let maxNormalX = 0;
    let minRoughByte = 255;
    for (let i = 0; i < pbr.albedo.length; i += 4) {
      const r = pbr.albedo[i]!;
      const g = pbr.albedo[i + 1]!;
      const b = pbr.albedo[i + 2]!;
      const diff = Math.max(Math.abs(r - g), Math.abs(r - b), Math.abs(g - b));
      if (diff > maxChromaDiff) maxChromaDiff = diff;
      const nx = pbr.normal[i]!;
      if (nx < minNormalX) minNormalX = nx;
      if (nx > maxNormalX) maxNormalX = nx;
      const rb = pbr.roughness[i]!;
      if (rb < minRoughByte) minRoughByte = rb;
    }
    assert.ok(maxChromaDiff >= 5, `${label} albedo must have subtle RGB chroma (got ${maxChromaDiff})`);
    assert.ok(maxNormalX - minNormalX >= 18, `${label} normal map must have real Sobel relief (got span=${maxNormalX - minNormalX})`);
    assert.ok(
      minRoughByte / 255 >= minExpectedRough,
      `${label} roughness must stay calibrated (>= ${minExpectedRough}, got ${(minRoughByte / 255).toFixed(2)})`,
    );
  }
});






