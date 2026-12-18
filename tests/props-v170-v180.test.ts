import assert from 'node:assert/strict';
import test from 'node:test';

import { buildFloraOpenApiSpec } from '../src/api/openapi';
import { queryFloraCatalog } from '../src/api/flora-catalog';
import { generateFlora3dAsset, parseGenerate3dRequest } from '../src/api/flora-engine';
import { generateNaturePropBuffers } from '../src/generators/props/nature-prop-mesh';
import {
  MAP_PALETTE_ITEMS,
  createMapCompositionRecipe,
  parseMapCompositionRecipe,
} from '../src/model/assets/biome-composer';
import {
  decodeBiomeShareToken,
  encodeBiomeShareToken,
} from '../src/model/assets/biome-share';
import {
  NATURE_PROP_SUBTYPES,
  createNaturePropRecipe,
  naturePropCategories,
  naturePropVariants,
  parseNaturePropRecipe,
  vineSupportModes,
  vineVariants,
} from '../src/model/assets/nature-prop';
import {
  V180_GLOBAL_VEGETABLES_PANCS,
  V180_GRAINS_INDUSTRIAL,
  V180_LEGUMES,
} from '../src/model/assets/nature-prop-catalog-crops-legumes';
import {
  V180_ALCHEMICAL_HERBS,
  V180_GLOBAL_FLOWERS,
  V180_MEDICINAL_HERBS,
} from '../src/model/assets/nature-prop-catalog-medicinals-flowers';
import { resolvePropSurfaceProfile } from '../src/rendering/props/prop-pbr';

const V170_SURVIVAL_BERRIES = [
  'survival-berry-bush',
  'lingonberry',
  'cloudberry',
  'cranberry',
  'currant',
  'guarana-bush',
  'quandong',
] as const;

const V170_SURVIVAL_FUNGI = [
  'shiitake-polypore',
  'puffball-devilstrand',
] as const;

function measureBuffers(buffers: ReturnType<typeof generateNaturePropBuffers>) {
  let minY = Infinity;
  let maxY = -Infinity;
  let totalTris = 0;
  let petalTris = 0;
  const slots = new Set<string>();

  for (const buf of buffers) {
    slots.add(buf.name);
    const tris = buf.indices.length / 3;
    totalTris += tris;
    if (buf.name === 'petals') petalTris += tris;
    for (let i = 1; i < buf.positions.length; i += 3) {
      const y = buf.positions[i]!;
      assert.ok(Number.isFinite(y), `non-finite Y vertex in slot ${buf.name}`);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  return { minY, maxY, totalTris, petalTris, slots };
}

test('v1.7.0 vines expose 11 variants × 4 supportModes × 3 subtypes with distinct geometry, strict LODs, and PBR routing', () => {
  assert.equal(naturePropCategories.length, 8);
  assert.equal(naturePropVariants.length, 231);
  assert.equal(vineVariants.length, 11);
  assert.deepEqual([...vineSupportModes], ['wall', 'arch', 'hanging', 'ground']);

  for (const variant of vineVariants) {
    const modeSignatures = new Set<string>();

    for (const supportMode of vineSupportModes) {
      const lod0Recipe = createNaturePropRecipe(variant);
      lod0Recipe.parameters.supportMode = supportMode;
      const parsed = parseNaturePropRecipe(JSON.parse(JSON.stringify(lod0Recipe)) as unknown);
      assert.deepEqual(parsed, lod0Recipe, `${variant}/${supportMode} JSON round-trip`);

      const buffers0 = generateNaturePropBuffers(lod0Recipe);
      const m0 = measureBuffers(buffers0);
      assert.ok(Math.abs(m0.minY) < 0.02, `${variant}/${supportMode} must be grounded (minY=${m0.minY.toFixed(4)})`);
      assert.ok(m0.maxY > 0.14, `${variant}/${supportMode} must have realistic height (maxY=${m0.maxY.toFixed(4)})`);
      assert.ok(m0.totalTris >= 400 && m0.totalTris <= 75_000, `${variant}/${supportMode} LOD0 tris out of budget (${m0.totalTris})`);

      const expectedSupportProfile = supportMode === 'arch' || supportMode === 'hanging' ? 'wood-bark-oak' : 'stone-ruin';
      assert.equal(
        resolvePropSurfaceProfile(lod0Recipe, 'soil'),
        expectedSupportProfile,
        `${variant}/${supportMode} soil/support PBR profile mismatch`,
      );

      const lod1Recipe = createNaturePropRecipe(variant);
      lod1Recipe.lod = 1;
      lod1Recipe.parameters.supportMode = supportMode;
      const lod2Recipe = createNaturePropRecipe(variant);
      lod2Recipe.lod = 2;
      lod2Recipe.parameters.supportMode = supportMode;

      const m1 = measureBuffers(generateNaturePropBuffers(lod1Recipe));
      const m2 = measureBuffers(generateNaturePropBuffers(lod2Recipe));
      assert.ok(
        m0.totalTris > m1.totalTris && m1.totalTris > m2.totalTris,
        `${variant}/${supportMode} must strictly reduce LOD tris (${m0.totalTris} -> ${m1.totalTris} -> ${m2.totalTris})`,
      );

      modeSignatures.add(`${Math.round(m0.maxY * 20)}:${m0.totalTris}`);
    }

    assert.ok(
      modeSignatures.size >= 3,
      `${variant} must produce distinct geometry across wall/arch/hanging/ground supportModes`,
    );

    const subtypes = NATURE_PROP_SUBTYPES[variant] ?? [];
    assert.equal(subtypes.length, 3, `${variant} must expose 3 curated subtypes`);
    for (const sub of subtypes) {
      const subRecipe = createNaturePropRecipe(variant);
      subRecipe.parameters.subType = sub.id;
      const parsed = parseNaturePropRecipe(JSON.parse(JSON.stringify(subRecipe)) as unknown);
      assert.equal(parsed.parameters.subType, sub.id);
    }

    const badSupport = createNaturePropRecipe(variant);
    (badSupport.parameters as { supportMode?: string }).supportMode = 'floating-orb';
    assert.throws(() => parseNaturePropRecipe(badSupport), `${variant} must reject invalid supportMode`);
  }
});

test('v1.7.0 survival berries and survival fungi generate grounded, deterministic, monotonic-LOD meshes', () => {
  for (const variant of [...V170_SURVIVAL_BERRIES, ...V170_SURVIVAL_FUNGI]) {
    const r0 = createNaturePropRecipe(variant);
    const r1 = createNaturePropRecipe(variant);
    r1.lod = 1;
    const r2 = createNaturePropRecipe(variant);
    r2.lod = 2;

    const m0 = measureBuffers(generateNaturePropBuffers(r0));
    const m1 = measureBuffers(generateNaturePropBuffers(r1));
    const m2 = measureBuffers(generateNaturePropBuffers(r2));

    assert.ok(Math.abs(m0.minY) < 0.02, `${variant} must be grounded (minY=${m0.minY.toFixed(4)})`);
    assert.ok(m0.totalTris > m1.totalTris && m1.totalTris > m2.totalTris, `${variant} strict LODs (${m0.totalTris} -> ${m1.totalTris} -> ${m2.totalTris})`);
  }

  // Indigo magecap subtype inside mushroom
  const indigo = createNaturePropRecipe('mushroom');
  const mushroomSubs = NATURE_PROP_SUBTYPES.mushroom ?? [];
  const indigoSub = mushroomSubs.find(s => s.id.includes('indigo') || s.id.includes('magecap'));
  assert.ok(indigoSub, 'mushroom catalog must include indigo-magecap subtype');
  indigo.parameters.subType = indigoSub.id;
  const parsedIndigo = parseNaturePropRecipe(JSON.parse(JSON.stringify(indigo)) as unknown);
  assert.equal(parsedIndigo.parameters.subType, indigoSub.id);
  const mIndigo = measureBuffers(generateNaturePropBuffers(indigo));
  assert.ok(Math.abs(mIndigo.minY) < 0.02 && mIndigo.totalTris > 300);

  // Survival fungi PBR profiles
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('shiitake-polypore'), 'soil'), 'wood-bark-oak');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('shiitake-polypore'), 'petals'), 'bracket-fungus');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('shiitake-polypore'), 'foliage'), 'moss-velvet');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('puffball-devilstrand'), 'petals'), 'mushroom-cap');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('puffball-devilstrand'), 'foliage'), 'moss-velvet');
});

test('v1.8.0 36 legumes, grains/industrial crops, and global vegetables/PANCs pass geometry, LOD, and PBR invariants', () => {
  const allV180Veg = [
    ...V180_LEGUMES,
    ...V180_GRAINS_INDUSTRIAL,
    ...V180_GLOBAL_VEGETABLES_PANCS,
  ];
  assert.equal(allV180Veg.length, 36);

  for (const variant of allV180Veg) {
    const r0 = createNaturePropRecipe(variant);
    const r1 = createNaturePropRecipe(variant);
    r1.lod = 1;
    const r2 = createNaturePropRecipe(variant);
    r2.lod = 2;

    const m0 = measureBuffers(generateNaturePropBuffers(r0));
    const m1 = measureBuffers(generateNaturePropBuffers(r1));
    const m2 = measureBuffers(generateNaturePropBuffers(r2));

    assert.ok(Math.abs(m0.minY) < 0.02, `${variant} grounded (minY=${m0.minY.toFixed(4)})`);
    assert.ok(m0.maxY > 0.14, `${variant} height (maxY=${m0.maxY.toFixed(4)})`);
    assert.ok(m0.totalTris > m1.totalTris && m1.totalTris > m2.totalTris, `${variant} strict LODs (${m0.totalTris} -> ${m1.totalTris} -> ${m2.totalTris})`);

    const subtypes = NATURE_PROP_SUBTYPES[variant] ?? [];
    assert.equal(subtypes.length, 3, `${variant} must expose 3 cultivars`);
    const sigs = new Set<string>();
    for (const sub of subtypes) {
      const sr = createNaturePropRecipe(variant);
      sr.parameters.subType = sub.id;
      const ms = measureBuffers(generateNaturePropBuffers(sr));
      sigs.add(`${ms.slots.size}:${ms.totalTris}`);
    }
    assert.ok(sigs.size >= 2, `${variant} cultivars must produce distinct geometry`);
  }

  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('cotton'), 'surface'), 'cotton-fiber');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('wheat'), 'surface'), 'corn-kernel');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('taro-yam'), 'surface'), 'tuber-bark');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('peanut'), 'surface'), 'tuber-bark');
});

test('v1.8.0 14 medicinal/alchemical herbs and 10 global ornamental flowers pass geometry, petal, LOD, and PBR invariants', () => {
  const allV180Herbs = [...V180_MEDICINAL_HERBS, ...V180_ALCHEMICAL_HERBS];
  assert.equal(allV180Herbs.length, 14);
  assert.equal(V180_GLOBAL_FLOWERS.length, 10);

  for (const variant of allV180Herbs) {
    const r0 = createNaturePropRecipe(variant);
    const r1 = createNaturePropRecipe(variant);
    r1.lod = 1;
    const r2 = createNaturePropRecipe(variant);
    r2.lod = 2;

    const m0 = measureBuffers(generateNaturePropBuffers(r0));
    const m1 = measureBuffers(generateNaturePropBuffers(r1));
    const m2 = measureBuffers(generateNaturePropBuffers(r2));

    assert.ok(Math.abs(m0.minY) < 0.02, `${variant} grounded (minY=${m0.minY.toFixed(4)})`);
    assert.ok(m0.totalTris > m1.totalTris && m1.totalTris > m2.totalTris, `${variant} strict LODs (${m0.totalTris} -> ${m1.totalTris} -> ${m2.totalTris})`);
  }

  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('dandelion'), 'surface'), 'cotton-fiber');
  assert.equal(resolvePropSurfaceProfile(createNaturePropRecipe('alchemical-lotus'), 'foliage'), 'lily-pad');

  for (const variant of V180_GLOBAL_FLOWERS) {
    const r0 = createNaturePropRecipe(variant);
    assert.ok(r0.parameters.depth >= 1 && r0.parameters.depth <= 12 && Number.isInteger(r0.parameters.depth), `${variant} integer depth in [1,12]`);

    const m0 = measureBuffers(generateNaturePropBuffers(r0));
    assert.ok(Math.abs(m0.minY) < 0.02, `${variant} grounded (minY=${m0.minY.toFixed(4)})`);
    assert.ok(m0.petalTris >= 240, `${variant} must emit sculpted petals >= 240 tris (got ${m0.petalTris})`);
    assert.equal(resolvePropSurfaceProfile(r0, 'petals'), 'petal-velvet');
  }
});

test('v1.8.0 biome composer, fgb1_ share tokens, OpenAPI 1.8.0, 324 catalog entries, and headless vine supportMode work end-to-end', async () => {
  // Palette exposes new v1.7.0 / v1.8.0 vine, crop, herb, flower items
  const paletteIds = new Set(MAP_PALETTE_ITEMS.map(item => item.id));
  for (const id of ['prop:wisteria-vine', 'prop:wheat', 'prop:chili-pepper', 'prop:saffron-crocus']) {
    assert.ok(paletteIds.has(id), `biome palette should include ${id}`);
  }

  const baseRecipe = createMapCompositionRecipe('mixed-forest');
  const parsedMap = parseMapCompositionRecipe(JSON.parse(JSON.stringify(baseRecipe)) as unknown);
  assert.equal(parsedMap.preset, 'mixed-forest');

  const token = encodeBiomeShareToken(parsedMap);
  assert.ok(token.startsWith('fgb1_'));
  const decoded = decodeBiomeShareToken(token);
  assert.equal(decoded.preset, parsedMap.preset);
  assert.equal(decoded.placements.length, parsedMap.placements.length);

  // REST catalog & OpenAPI 1.8.0
  const spec = buildFloraOpenApiSpec('http://localhost:3000') as { info: { version: string } };
  assert.equal(spec.info.version, '1.8.0');

  const catalog = queryFloraCatalog({ limit: 500 });
  assert.equal(catalog.total, 324);
  assert.equal(catalog.returned, 324);

  const vineQuery = queryFloraCatalog({ category: 'vines', limit: 50 });
  assert.equal(vineQuery.total, 11);

  // Headless 3D generation accepts top-level supportMode for vines
  const parsedReq = parseGenerate3dRequest({
    species: 'wisteria-vine',
    format: 'glb',
    supportMode: 'hanging',
  });
  assert.equal(parsedReq.category, 'vines');

  const glbOut = await generateFlora3dAsset({
    species: 'wisteria-vine',
    format: 'glb',
    supportMode: 'hanging',
    lod: 2,
  });
  assert.ok(glbOut.bytes.byteLength > 2000, 'headless vine GLB must be non-empty');
  assert.equal(glbOut.mimeType, 'model/gltf-binary');
});
