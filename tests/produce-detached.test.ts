import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import express from 'express';
import { EphemeralArtifactStore } from '../src/api/artifact-store';
import { createFloraApiRouter } from '../src/api/express-router';
import { generateFlora25dAsset } from '../src/api/flora-25d-engine';
import { getCategoryOrSpeciesSchema, queryFloraCatalog } from '../src/api/flora-catalog';
import { generateFlora3dAsset } from '../src/api/flora-engine';
import { generateFloraEnginePackZip } from '../src/api/flora-engine-pack';
import { handleMcpJsonRpcMessage } from '../src/api/mcp-handler';
import { validateGlbBuffer } from '../src/export/glb-validator';
import { createNaturePropAsset, generateNaturePropBuffers } from '../src/generators/props/nature-prop-mesh';
import { adaptNaturePropToPlantGraph } from '../src/generators/vegetation/plant-graph-adapters';
import {
  PRODUCE_SECTION_GROUPS,
  PRODUCE_SUBTYPES,
} from '../src/model/assets/nature-prop-catalog-produce';
import {
  createNaturePropRecipe,
  NATURE_PROP_PRESETS,
  parseNaturePropRecipe,
  producePresentations,
  produceRipenessStates,
  produceVariants,
} from '../src/model/assets/nature-prop';
import { migrateAndParseNaturePropRecipe, serializeCanonicalRecipe } from '../src/model/assets/recipe-schema';
import { generateNaturePropPbrPixels, resolvePropSurfaceProfile } from '../src/rendering/props/prop-pbr';

test('detached produce catalog has 48 unique items partitioned across 4 section groups with valid recipes', () => {
  assert.equal(produceVariants.length, 48);
  assert.equal(PRODUCE_SECTION_GROUPS.length, 4);

  const seen = new Set<string>();
  for (const group of PRODUCE_SECTION_GROUPS) {
    for (const variant of group.variants) {
      assert.ok(!seen.has(variant), `Duplicate produce variant in groups: ${variant}`);
      seen.add(variant);
    }
  }
  assert.equal(seen.size, produceVariants.length);

  for (const variant of produceVariants) {
    assert.ok(seen.has(variant), `Produce variant missing from section groups: ${variant}`);
    const preset = NATURE_PROP_PRESETS[variant];
    assert.equal(preset.category, 'produce');
    const recipe = createNaturePropRecipe(variant);
    assert.ok(producePresentations.includes(recipe.parameters.presentation ?? 'whole'));
    assert.ok(produceRipenessStates.includes(recipe.parameters.ripeness ?? 'ripe'));

    // Round-trip via canonical v2 schema
    const canonical = serializeCanonicalRecipe(recipe);
    const migrated = migrateAndParseNaturePropRecipe(JSON.parse(canonical) as unknown);
    assert.deepEqual(migrated.recipe, recipe);
  }

  // Survival berries have 7 iconic survival colors and mushrooms have 6 cultivars
  assert.equal(PRODUCE_SUBTYPES['produce-survival-berry']?.length, 7);
  assert.equal(PRODUCE_SUBTYPES['produce-mushroom']?.length, 6);

  // Strict boundary validation rejects invalid presentation & ripeness values
  const invalidPres = createNaturePropRecipe('produce-avocado');
  (invalidPres.parameters as unknown as Record<string, unknown>).presentation = 'sliced';
  assert.throws(() => parseNaturePropRecipe(invalidPres));

  const invalidRipe = createNaturePropRecipe('produce-apple');
  (invalidRipe.parameters as unknown as Record<string, unknown>).ripeness = 'moldy';
  assert.throws(() => parseNaturePropRecipe(invalidRipe));
});

test('all 48 detached produce items build grounded, finite, deterministic 3D meshes across whole, halved, and cluster', () => {
  for (const variant of produceVariants) {
    for (const presentation of producePresentations) {
      const recipe = createNaturePropRecipe(variant, `TEST-${variant}-${presentation}`);
      recipe.parameters.presentation = presentation;
      recipe.lod = 1;

      const buffersA = generateNaturePropBuffers(recipe);
      const buffersB = generateNaturePropBuffers(recipe);

      assert.ok(buffersA.length >= 1, `${variant}/${presentation} must produce buffers`);
      assert.equal(buffersA.length, buffersB.length, `${variant}/${presentation} must be deterministic`);

      let totalTris = 0;
      let minY = Infinity;
      let maxY = -Infinity;

      for (let b = 0; b < buffersA.length; b++) {
        const buf = buffersA[b]!;
        const bufB = buffersB[b]!;
        assert.equal(buf.positions.length, bufB.positions.length);
        assert.equal(buf.indices.length, bufB.indices.length);
        assert.equal(buf.indices.length % 3, 0);
        const vertCount = buf.positions.length / 3;
        totalTris += buf.indices.length / 3;

        for (let i = 0; i < buf.positions.length; i += 3) {
          const x = buf.positions[i]!;
          const y = buf.positions[i + 1]!;
          const z = buf.positions[i + 2]!;
          assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), `${variant}/${presentation} finite`);
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
        for (let i = 0; i < buf.indices.length; i++) {
          const idx = buf.indices[i]!;
          assert.ok(idx >= 0 && idx < vertCount, `${variant}/${presentation} index in range`);
        }
      }

      assert.ok(totalTris >= 24, `${variant}/${presentation} should have >= 24 tris (got ${totalTris})`);
      assert.ok(Math.abs(minY) <= 0.025, `${variant}/${presentation} should rest on y=0 (minY=${minY})`);
      assert.ok(maxY > 0.02, `${variant}/${presentation} should have positive height (maxY=${maxY})`);
    }
  }

  // Halved avocado exposes cut flesh slot ('petals') and distinct geometry from whole
  const wholeAvocado = createNaturePropRecipe('produce-avocado', 'AVO-1');
  wholeAvocado.parameters.presentation = 'whole';
  const halvedAvocado = createNaturePropRecipe('produce-avocado', 'AVO-1');
  halvedAvocado.parameters.presentation = 'halved';

  const wholeSlots = generateNaturePropBuffers(wholeAvocado).map(b => b.name);
  const halvedSlots = generateNaturePropBuffers(halvedAvocado).map(b => b.name);
  assert.ok(!wholeSlots.includes('petals'));
  assert.ok(halvedSlots.includes('petals'));

  // PlantGraph adapter handles detached produce cleanly
  const graph = adaptNaturePropToPlantGraph(halvedAvocado);
  assert.equal(graph.speciesId, 'produce:produce-avocado');
  assert.ok(graph.organs.length > 0);
});

test('all 4 ripeness states and new produce PBR profiles (citrus-peel, produce-flesh, produce-rotten) synthesize cleanly', () => {
  const ripeOrange = createNaturePropRecipe('produce-orange', 'CITRUS-01');
  ripeOrange.parameters.presentation = 'halved';
  ripeOrange.parameters.ripeness = 'ripe';
  assert.equal(resolvePropSurfaceProfile(ripeOrange, 'surface'), 'citrus-peel');
  assert.equal(resolvePropSurfaceProfile(ripeOrange, 'petals'), 'produce-flesh');

  const rottenApple = createNaturePropRecipe('produce-apple', 'SPOIL-01');
  rottenApple.parameters.presentation = 'halved';
  rottenApple.parameters.ripeness = 'rotten';
  assert.equal(resolvePropSurfaceProfile(rottenApple, 'surface'), 'produce-rotten');
  assert.equal(resolvePropSurfaceProfile(rottenApple, 'petals'), 'produce-rotten');

  for (const [recipe, slot] of [
    [ripeOrange, 'surface'] as const,
    [ripeOrange, 'petals'] as const,
    [rottenApple, 'surface'] as const,
  ]) {
    const pixels = generateNaturePropPbrPixels(recipe, slot, 64);
    assert.equal(pixels.size, 64);
    assert.equal(pixels.albedo.length, 64 * 64 * 4);
    assert.equal(pixels.normal.length, 64 * 64 * 4);
    assert.equal(pixels.roughness.length, 64 * 64 * 4);
    assert.equal(pixels.ao.length, 64 * 64 * 4);
  }

  // Compare vertex colors between unripe, ripe, overripe, and rotten states
  const colorByRipeness = new Map<string, number>();
  for (const ripeness of produceRipenessStates) {
    const rec = createNaturePropRecipe('produce-apple', 'RIPE-CMP');
    rec.parameters.presentation = 'whole';
    rec.parameters.ripeness = ripeness;
    const bufs = generateNaturePropBuffers(rec);
    const surface = bufs.find(b => b.name === 'surface')!;
    let sumR = 0;
    let sumG = 0;
    for (let i = 0; i < surface.colors.length; i += 3) {
      sumR += surface.colors[i]!;
      sumG += surface.colors[i + 1]!;
    }
    const avgRatio = sumR / Math.max(1e-6, sumG);
    colorByRipeness.set(ripeness, avgRatio);

    const asset = createNaturePropAsset(rec);
    assert.ok(asset.triangleCount > 24);
    asset.dispose();
  }

  // Ripe red apple has higher R/G ratio than unripe green apple
  assert.ok(colorByRipeness.get('ripe')! > colorByRipeness.get('unripe')!);
});

test('v1.5.0 headless 3D, 2.5D, Engine Pack, REST API, and MCP support detached produce presentation & ripeness', async () => {
  // Catalog & schema
  const catalog = queryFloraCatalog({ category: 'produce' });
  assert.equal(catalog.total, 48);
  assert.equal(catalog.returned, 48);
  assert.ok(catalog.items.some(item => item.id === 'produce-avocado'));
  assert.ok(catalog.items.some(item => item.id === 'produce-durian'));
  assert.ok(catalog.items.some(item => item.id === 'produce-survival-berry'));

  const schema = getCategoryOrSpeciesSchema('produce') as {
    presentations: string[];
    ripenessStates: string[];
    variants: string[];
  };
  assert.equal(schema.variants.length, 48);
  assert.deepEqual(schema.presentations, ['whole', 'halved', 'cluster']);
  assert.deepEqual(schema.ripenessStates, ['unripe', 'ripe', 'overripe', 'rotten']);

  // Headless 3D GLB
  const glbOut = await generateFlora3dAsset({
    species: 'produce-cocoa',
    presentation: 'halved',
    ripeness: 'ripe',
    lod: 1,
    format: 'glb',
  });
  assert.equal(glbOut.category, 'produce');
  assert.equal(validateGlbBuffer(new Uint8Array(glbOut.bytes).buffer).valid, true);
  assert.equal((glbOut.recipe as { parameters: { presentation?: string } }).parameters.presentation, 'halved');

  // Headless 2.5D Game Sprite PNG
  const spriteOut = await generateFlora25dAsset({
    mode: 'game-sprites',
    species: 'produce-pumpkin',
    presentation: 'whole',
    ripeness: 'ripe',
    outputFormat: 'png',
    directions: 4,
    animFrames: 1,
    frameResolution: 48,
    lod: 2,
  });
  assert.equal(spriteOut.category, 'produce');
  assert.equal(spriteOut.bytes[0], 0x89);
  assert.equal(spriteOut.bytes[1], 0x50);

  // Headless Godot 4 Engine Pack
  const engineOut = await generateFloraEnginePackZip({
    engine: 'godot4',
    species: 'produce-apple',
    presentation: 'whole',
    ripeness: 'rotten',
    lod: 2,
    includeMultiLod: false,
  });
  assert.equal(engineOut.bytes[0], 0x50);
  assert.equal(engineOut.bytes[1], 0x4b);

  // Live Express HTTP + MCP check
  const store = new EphemeralArtifactStore();
  const app = express();
  app.use(createFloraApiRouter({ artifactStore: store }));
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { version: string; speciesCount: number; categories: string[] };
    assert.equal(health.version, '1.8.0');
    assert.equal(health.speciesCount, 324);
    assert.ok(health.categories.includes('produce'));

    const genRes = await fetch(`${baseUrl}/api/v1/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        species: 'produce-avocado',
        presentation: 'halved',
        ripeness: 'ripe',
        lod: 1,
        format: 'glb',
        responseMode: 'json',
      }),
    });
    assert.equal(genRes.status, 200);
    const genJson = (await genRes.json()) as { category: string; species: string; downloadUrl: string };
    assert.equal(genJson.category, 'produce');
    assert.equal(genJson.species, 'produce-avocado');
    assert.ok(genJson.downloadUrl.includes('/api/v1/artifacts/'));

    const mcpResp = await handleMcpJsonRpcMessage(
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'flora_validate_recipe',
          arguments: {
            species: 'produce-survival-berry',
            subType: 'red-berry',
            presentation: 'cluster',
            ripeness: 'overripe',
          },
        },
      },
      { artifactStore: store, publicBaseUrl: baseUrl },
    );
    assert.equal(mcpResp?.error, undefined);
    const text = ((mcpResp?.result as { content: Array<{ text: string }> }).content[0]!).text;
    assert.ok(text.includes('"produce-survival-berry"'));
    assert.ok(text.includes('"overripe"'));
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
