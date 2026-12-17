import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';
import { createFloraApiRouter } from '../src/api/express-router';
import { MAX_25D_BATCH_ITEMS, generateFlora25dBatchZip } from '../src/api/flora-25d-engine';
import {
  FLORA_BIOME_EXPORT_FORMATS,
  MAX_HEADLESS_BIOME_PLACEMENTS,
  generateFloraBiome3d,
  listBiomesCatalog,
} from '../src/api/flora-biome-engine';
import { validateGlbBuffer } from '../src/export/glb-validator';
import { createMapCompositionRecipe } from '../src/model/assets/biome-composer';

async function startTestV12Server(options?: { apiKey?: string }) {
  const app = express();
  app.use(createFloraApiRouter({ apiKey: options?.apiKey, rateLimitPerMinute: 120 }));
  const server = await new Promise<import('node:http').Server>(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close(err => (err ? reject(err) : resolve()));
      }),
  };
}

test('headless 2.5D batch engine packages multiple species into a deterministic ZIP and enforces item/pixel DoS caps', async () => {
  const batch = await generateFlora25dBatchZip({
    filename: 'rpg-botanical-pack',
    defaults: { lod: 2, frameResolution: 32 },
    items: [
      {
        mode: 'game-sprites',
        species: 'sunflower',
        seed: 'BATCH-SUN-1',
        styleId: 'isometric-2to1',
        directions: 2,
        animFrames: 1,
      },
      {
        mode: 'sprite-stack',
        species: 'basil',
        seed: 'BATCH-BASIL-1',
        sliceCount: 8,
        sliceResolution: 32,
      },
    ],
  });

  assert.equal(batch.mimeType, 'application/zip');
  assert.equal(batch.filename, 'rpg-botanical-pack.zip');
  assert.equal(batch.items.length, 2);
  assert.equal(batch.bytes[0], 0x50);
  assert.equal(batch.bytes[1], 0x4b);
  assert.ok(batch.totalPixels > 0);

  const zipText = new TextDecoder('latin1').decode(batch.bytes);
  assert.ok(zipText.includes('batch-25d-manifest.json'));
  assert.ok(zipText.includes(batch.items[0]!.pngPath));
  assert.ok(zipText.includes(batch.items[0]!.manifestPath));
  assert.ok(zipText.includes(batch.items[1]!.pngPath));
  assert.ok(zipText.includes(batch.items[1]!.manifestPath));

  // Reject > MAX_25D_BATCH_ITEMS items
  await assert.rejects(
    () =>
      generateFlora25dBatchZip({
        items: Array.from({ length: MAX_25D_BATCH_ITEMS + 1 }, () => ({
          mode: 'game-sprites',
          species: 'sunflower',
        })),
      }),
    /excede o limite máximo/,
  );

  // Reject empty items array
  await assert.rejects(() => generateFlora25dBatchZip({ items: [] }), /1 a 6 especificações/);
});

test('listBiomesCatalog exposes 4 botanical biomes, terrain themes, conditions, and export formats', () => {
  const catalog = listBiomesCatalog();
  assert.equal(catalog.presets.length, 4);
  assert.equal(catalog.maxPlacements, MAX_HEADLESS_BIOME_PLACEMENTS);
  assert.deepEqual([...catalog.formats], [...FLORA_BIOME_EXPORT_FORMATS]);
  assert.ok(catalog.presets.some(p => p.id === 'flower-garden'));
  assert.ok(catalog.presets.some(p => p.id === 'vegetable-farm'));
  assert.ok(catalog.presets.some(p => p.id === 'fruit-orchard'));
  assert.ok(catalog.presets.some(p => p.id === 'mixed-forest'));
  assert.ok(catalog.paletteCount >= 40);
  assert.ok(catalog.environmentalConditions.includes('snow'));
});

test('headless 3D biome engine generates valid GLB, OBJ, OBJ+MTL ZIP, and Manifest with colliders, climate, and placement cap', async () => {
  // 1. Validated GLB 2.0 with world-space extras.floraGenColliders
  const glbOut = await generateFloraBiome3d({
    preset: 'flower-garden',
    seed: 'BIOME-GLB-1',
    lod: 2,
    density: 0.25,
    plotRadius: 5,
    environmentCondition: 'snow',
    forestAgeYears: 60,
    format: 'glb',
  });
  assert.equal(glbOut.mimeType, 'model/gltf-binary');
  assert.ok(glbOut.filename.endsWith('.glb'));
  assert.ok(glbOut.plantCount > 0);
  assert.ok(glbOut.triangles > 0);
  assert.ok(glbOut.colliderCount > 0);
  assert.equal(glbOut.recipe.environmentCondition, 'snow');
  assert.equal(glbOut.recipe.forestAgeYears, 60);

  const glbAb = new Uint8Array(glbOut.bytes).buffer;
  const report = validateGlbBuffer(glbAb);
  assert.equal(report.valid, true, report.errors.join('; '));
  const glbJsonText = new TextDecoder('latin1').decode(glbOut.bytes);
  assert.ok(glbJsonText.includes('floraGenColliders'));

  // 2. OBJ output
  const objOut = await generateFloraBiome3d({
    preset: 'vegetable-farm',
    seed: 'BIOME-OBJ-1',
    lod: 2,
    density: 0.25,
    format: 'obj',
  });
  assert.equal(objOut.mimeType, 'text/plain; charset=utf-8');
  assert.ok(new TextDecoder().decode(objOut.bytes).includes('v '));

  // 3. OBJ + MTL + Manifest ZIP
  const zipOut = await generateFloraBiome3d({
    preset: 'fruit-orchard',
    seed: 'BIOME-ZIP-1',
    lod: 2,
    density: 0.25,
    format: 'obj-mtl-zip',
  });
  assert.equal(zipOut.mimeType, 'application/zip');
  assert.equal(zipOut.bytes[0], 0x50);
  assert.equal(zipOut.bytes[1], 0x4b);

  // 4. Manifest JSON
  const manifestOut = await generateFloraBiome3d({
    preset: 'mixed-forest',
    seed: 'BIOME-MAN-1',
    lod: 2,
    density: 0.25,
    format: 'manifest',
  });
  assert.equal(manifestOut.mimeType, 'application/json; charset=utf-8');
  const parsed = JSON.parse(new TextDecoder().decode(manifestOut.bytes)) as {
    manifest: { category: string; speciesId: string };
    stats: { plants: number; triangles: number };
  };
  assert.equal(parsed.manifest.category, 'composer');
  assert.equal(parsed.manifest.speciesId, 'mixed-forest');
  assert.ok(parsed.stats.plants > 0);

  // 5. Reject custom MapCompositionRecipe exceeding MAX_HEADLESS_BIOME_PLACEMENTS
  const baseRecipe = createMapCompositionRecipe('flower-garden', 'OVER-CAP-1');
  const samplePlacement = baseRecipe.placements[0]!;
  const oversizedPlacements = Array.from({ length: MAX_HEADLESS_BIOME_PLACEMENTS + 1 }, (_, i) => ({
    ...samplePlacement,
    id: i + 1,
    x: (i % 5) - 2,
    z: Math.floor(i / 5) - 2,
  }));
  await assert.rejects(
    () =>
      generateFloraBiome3d({
        format: 'manifest',
        recipe: { ...baseRecipe, placements: oversizedPlacements },
      }),
    /excede o limite de 24 plantas/,
  );

  // 6. Reject unknown biome preset
  await assert.rejects(
    () => generateFloraBiome3d({ preset: 'martian-crater' }),
    /Bioma inválido/,
  );
});

test('REST API v1.2.0, OpenAPI 3.1, MCP HTTP (13 tools / 5 resources), and API key auth work end-to-end for batch-25d and biomes', async () => {
  const srv = await startTestV12Server();
  try {
    // Health & OpenAPI v1.2.0
    const healthRes = await fetch(`${srv.baseUrl}/api/v1/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as {
      version: string;
      biomeFormats: string[];
      endpoints: Record<string, string>;
    };
    assert.equal(health.version, '1.8.0');
    assert.ok(health.biomeFormats.includes('glb'));
    assert.ok(health.endpoints.batch25d?.endsWith('/api/v1/batch-25d'));
    assert.ok(health.endpoints.biomes?.endsWith('/api/v1/biomes'));
    assert.ok(health.endpoints.generateBiome?.endsWith('/api/v1/generate-biome'));

    const openapiRes = await fetch(`${srv.baseUrl}/api/v1/openapi.json`);
    assert.equal(openapiRes.status, 200);
    const openapi = (await openapiRes.json()) as {
      info: { version: string };
      paths: Record<string, unknown>;
    };
    assert.equal(openapi.info.version, '1.8.0');
    assert.ok('/api/v1/batch-25d' in openapi.paths);
    assert.ok('/api/v1/biomes' in openapi.paths);
    assert.ok('/api/v1/generate-biome' in openapi.paths);

    // GET /api/v1/biomes
    const biomesRes = await fetch(`${srv.baseUrl}/api/v1/biomes`);
    assert.equal(biomesRes.status, 200);
    const biomes = (await biomesRes.json()) as { presets: Array<{ id: string }> };
    assert.equal(biomes.presets.length, 4);

    // POST /api/v1/batch-25d (direct binary ZIP)
    const batchBinRes = await fetch(`${srv.baseUrl}/api/v1/batch-25d`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'http-pack-25d',
        defaults: { lod: 2, frameResolution: 32 },
        items: [
          { mode: 'game-sprites', species: 'sunflower', directions: 2, animFrames: 1 },
          { mode: 'sprite-stack', species: 'basil', sliceCount: 8, sliceResolution: 32 },
        ],
      }),
    });
    assert.equal(batchBinRes.status, 200);
    assert.equal(batchBinRes.headers.get('content-type'), 'application/zip');
    assert.equal(batchBinRes.headers.get('x-flora-batch-count'), '2');
    const batchZipBytes = new Uint8Array(await batchBinRes.arrayBuffer());
    assert.equal(batchZipBytes[0], 0x50);
    assert.equal(batchZipBytes[1], 0x4b);

    // POST /api/v1/generate-biome (direct binary GLB)
    const biomeBinRes = await fetch(`${srv.baseUrl}/api/v1/generate-biome`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        preset: 'flower-garden',
        seed: 'HTTP-BIOME-1',
        lod: 2,
        density: 0.35,
        format: 'glb',
      }),
    });
    assert.equal(biomeBinRes.status, 200);
    assert.equal(biomeBinRes.headers.get('content-type'), 'model/gltf-binary');
    assert.equal(biomeBinRes.headers.get('x-flora-biome-preset'), 'flower-garden');
    const biomeGlbBuf = await biomeBinRes.arrayBuffer();
    assert.equal(validateGlbBuffer(biomeGlbBuf).valid, true);

    // POST /api/v1/generate-biome (JSON mode -> download ephemeral artifact)
    const biomeJsonRes = await fetch(`${srv.baseUrl}/api/v1/generate-biome`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        preset: 'vegetable-farm',
        lod: 2,
        density: 0.3,
        format: 'obj-mtl-zip',
        responseMode: 'json',
      }),
    });
    assert.equal(biomeJsonRes.status, 200);
    const biomeJson = (await biomeJsonRes.json()) as {
      downloadPath: string;
      plantCount: number;
      colliderCount: number;
    };
    assert.ok(biomeJson.plantCount > 0);
    assert.ok(biomeJson.colliderCount > 0);
    const biomeDlRes = await fetch(`${srv.baseUrl}${biomeJson.downloadPath}`);
    assert.equal(biomeDlRes.status, 200);
    const biomeDlBytes = new Uint8Array(await biomeDlRes.arrayBuffer());
    assert.equal(biomeDlBytes[0], 0x50);
    assert.equal(biomeDlBytes[1], 0x4b);

    // MCP HTTP: 13 tools, 5 resources, flora://biomes, flora_list_biomes, flora_generate_batch_25d_zip, flora_generate_biome_3d
    const toolsRes = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 10, method: 'tools/list' }),
    });
    const toolsJson = (await toolsRes.json()) as { result: { tools: Array<{ name: string }> } };
    assert.equal(toolsJson.result.tools.length, 18);
    assert.ok(toolsJson.result.tools.some(t => t.name === 'flora_generate_batch_25d_zip'));
    assert.ok(toolsJson.result.tools.some(t => t.name === 'flora_list_biomes'));
    assert.ok(toolsJson.result.tools.some(t => t.name === 'flora_generate_biome_3d'));

    const resListRes = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 11, method: 'resources/list' }),
    });
    const resListJson = (await resListRes.json()) as { result: { resources: Array<{ uri: string }> } };
    assert.equal(resListJson.result.resources.length, 8);
    assert.ok(resListJson.result.resources.some(r => r.uri === 'flora://biomes'));

    const readBiomesRes = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 12,
        method: 'resources/read',
        params: { uri: 'flora://biomes' },
      }),
    });
    const readBiomesJson = (await readBiomesRes.json()) as {
      result: { contents: Array<{ text: string }> };
    };
    const biomesPayload = JSON.parse(readBiomesJson.result.contents[0]!.text) as { presets: unknown[] };
    assert.equal(biomesPayload.presets.length, 4);

    const mcpBiomeCall = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 13,
        method: 'tools/call',
        params: {
          name: 'flora_generate_biome_3d',
          arguments: { preset: 'flower-garden', lod: 2, density: 0.35, format: 'glb' },
        },
      }),
    });
    const mcpBiomeJson = (await mcpBiomeCall.json()) as {
      result: { isError?: boolean; structuredContent: { downloadUrl: string; plantCount: number } };
    };
    assert.notEqual(mcpBiomeJson.result.isError, true);
    assert.ok(mcpBiomeJson.result.structuredContent.plantCount > 0);
    assert.ok(mcpBiomeJson.result.structuredContent.downloadUrl.includes('/api/v1/artifacts/'));

    const mcpBatch25dCall = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 14,
        method: 'tools/call',
        params: {
          name: 'flora_generate_batch_25d_zip',
          arguments: {
            defaults: { lod: 2, frameResolution: 32 },
            items: [{ mode: 'game-sprites', species: 'sunflower', directions: 2, animFrames: 1 }],
          },
        },
      }),
    });
    const mcpBatch25dJson = (await mcpBatch25dCall.json()) as {
      result: { isError?: boolean; structuredContent: { downloadUrl: string; items: unknown[] } };
    };
    assert.notEqual(mcpBatch25dJson.result.isError, true);
    assert.equal(mcpBatch25dJson.result.structuredContent.items.length, 1);
  } finally {
    await srv.close();
  }

  // Verify FLORA_API_KEY 401 guard on all v1.2.0 endpoints
  const secured = await startTestV12Server({ apiKey: 'test-v12-secret-key' });
  try {
    const unauthBiomes = await fetch(`${secured.baseUrl}/api/v1/biomes`);
    assert.equal(unauthBiomes.status, 401);

    const unauthGenBiome = await fetch(`${secured.baseUrl}/api/v1/generate-biome`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preset: 'flower-garden' }),
    });
    assert.equal(unauthGenBiome.status, 401);

    const unauthBatch25d = await fetch(`${secured.baseUrl}/api/v1/batch-25d`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [{ mode: 'game-sprites', species: 'sunflower' }] }),
    });
    assert.equal(unauthBatch25d.status, 401);

    const authOk = await fetch(`${secured.baseUrl}/api/v1/biomes`, {
      headers: { Authorization: 'Bearer test-v12-secret-key' },
    });
    assert.equal(authOk.status, 200);
  } finally {
    await secured.close();
  }
});
