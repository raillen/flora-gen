import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';
import { EphemeralArtifactStore } from '../src/api/artifact-store';
import { createFloraApiRouter } from '../src/api/express-router';
import {
  FLORA_API_CATEGORIES,
  getAllCatalogEntries,
  getCategoryOrSpeciesSchema,
  listCuratedPresets,
  queryFloraCatalog,
} from '../src/api/flora-catalog';
import {
  generateFlora3dAsset,
  generateFlora3dBatchZip,
  parseGenerate3dRequest,
} from '../src/api/flora-engine';
import {
  MCP_PROTOCOL_VERSION,
  handleMcpJsonRpcMessage,
  resolveConfinedOutputPath,
} from '../src/api/mcp-handler';
import { validateGlbBuffer } from '../src/export/glb-validator';

async function startTestApiServer(options?: { apiKey?: string }) {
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

test('unified 3D catalog exposes 150+ species across all 9 categories, presets, and schemas', () => {
  const all = getAllCatalogEntries();
  assert.ok(all.length >= 150, `Expected >= 150 catalog entries, got ${all.length}`);

  const queried = queryFloraCatalog({ limit: 300 });
  assert.equal(queried.categories.length, FLORA_API_CATEGORIES.length);
  for (const cat of queried.categories) {
    assert.ok(cat.count > 0, `Category ${cat.id} should have entries`);
  }

  const ipeSearch = queryFloraCatalog({ search: 'ipê' });
  assert.ok(ipeSearch.items.some(item => item.id === 'ipe-yellow'));

  const presets = listCuratedPresets();
  assert.equal(presets.length, 16);

  const oakSchema = getCategoryOrSpeciesSchema('oak');
  assert.equal(oakSchema.category, 'trees');
  const sunflowerSchema = getCategoryOrSpeciesSchema('sunflower');
  assert.equal(sunflowerSchema.category, 'flowers');
});

test('headless 3D engine generates valid GLB, OBJ, OBJ+MTL ZIP, Multi-LOD ZIP, Manifest, and Batch packs across all botanical pipelines', async () => {
  const glbCases = [
    { species: 'oak', lod: 2, format: 'glb', seed: 'API-OAK-1' },
    { species: 'ipe-yellow', lod: 2, format: 'glb', seed: 'API-IPE-1' },
    { species: 'azalea', lod: 2, format: 'glb', seed: 'API-SHRUB-1' },
    { species: 'victoria', lod: 2, format: 'glb', seed: 'API-AQUA-1' },
    { species: 'sunflower', lod: 1, format: 'glb', seed: 'API-FLOW-1' },
  ] as const;

  for (const spec of glbCases) {
    const out = await generateFlora3dAsset(spec);
    assert.equal(out.mimeType, 'model/gltf-binary');
    assert.ok(out.filename.endsWith('.glb'));
    const ab = new Uint8Array(out.bytes).buffer;
    const report = validateGlbBuffer(ab);
    assert.equal(report.valid, true, `${spec.species}: ${report.errors.join('; ')}`);
    assert.ok(out.manifest.geometry.triangles > 0);
  }

  const objOut = await generateFlora3dAsset({ species: 'sunflower', lod: 2, format: 'obj' });
  assert.ok(new TextDecoder().decode(objOut.bytes).includes('v '));

  const objZipOut = await generateFlora3dAsset({ species: 'basil', lod: 2, format: 'obj-mtl-zip' });
  assert.equal(objZipOut.bytes[0], 0x50);
  assert.equal(objZipOut.bytes[1], 0x4b);

  const multiLodOut = await generateFlora3dAsset({ species: 'sunflower', format: 'multi-lod-zip' });
  assert.equal(multiLodOut.bytes[0], 0x50);
  assert.equal(multiLodOut.bytes[1], 0x4b);
  assert.equal(multiLodOut.manifest.lodFiles.length, 3);

  const manifestOut = await generateFlora3dAsset({ presetId: 'ipe-golden-cerrado', lod: 2, format: 'manifest' });
  const parsedManifest = JSON.parse(new TextDecoder().decode(manifestOut.bytes)) as { manifest: { speciesId: string } };
  assert.equal(parsedManifest.manifest.speciesId, 'ipe-yellow');

  const batchOut = await generateFlora3dBatchZip({
    filename: 'mini-garden',
    items: [
      { species: 'sunflower', lod: 2, format: 'glb', seed: 'B-1' },
      { species: 'basil', lod: 2, format: 'obj', seed: 'B-2' },
    ],
  });
  assert.equal(batchOut.items.length, 2);
  assert.equal(batchOut.bytes[0], 0x50);
  assert.equal(batchOut.bytes[1], 0x4b);
});

test('path confinement and request validation reject traversal escapes and invalid inputs', () => {
  const safe = resolveConfinedOutputPath('/tmp/flora-sandbox', 'assets/trees/oak.glb');
  assert.equal(safe, '/tmp/flora-sandbox/assets/trees/oak.glb');

  assert.throws(() => resolveConfinedOutputPath('/tmp/flora-sandbox', '../escape.glb'), /Acesso negado/);
  assert.throws(() => resolveConfinedOutputPath('/tmp/flora-sandbox', '/etc/passwd'), /Acesso negado/);
  assert.throws(() => parseGenerate3dRequest({ species: 'unknown-alien-plant' }), /desconhecida/);
  assert.throws(() => parseGenerate3dRequest({ species: 'oak', lod: 9 }), /LOD inválido/);
  assert.throws(() => parseGenerate3dRequest({ species: 'oak', format: 'fbx' }), /Formato inválido/);
});

test('REST API (/api/v1/*) and MCP Streamable HTTP (/mcp) serve catalog, generate binaries, and download artifacts end-to-end', async () => {
  const srv = await startTestApiServer();
  try {
    const healthRes = await fetch(`${srv.baseUrl}/api/v1/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { status: string; speciesCount: number };
    assert.equal(health.status, 'ok');
    assert.ok(health.speciesCount >= 150);

    const openApiRes = await fetch(`${srv.baseUrl}/api/v1/openapi.json`);
    assert.equal(openApiRes.status, 200);
    const openApi = (await openApiRes.json()) as { openapi: string; paths: Record<string, unknown> };
    assert.equal(openApi.openapi, '3.1.0');
    assert.ok(openApi.paths['/api/v1/generate']);
    assert.ok(openApi.paths['/mcp']);

    // Direct binary GLB download
    const binRes = await fetch(`${srv.baseUrl}/api/v1/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ species: 'sunflower', lod: 2, format: 'glb', seed: 'HTTP-BIN-1' }),
    });
    assert.equal(binRes.status, 200);
    assert.equal(binRes.headers.get('content-type'), 'model/gltf-binary');
    const glbBuf = await binRes.arrayBuffer();
    assert.equal(validateGlbBuffer(glbBuf).valid, true);

    // MCP initialize + tools/list + tools/call flora_generate_3d_asset + artifact download
    const initRes = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    });
    assert.equal(initRes.status, 200);
    const initJson = (await initRes.json()) as { result: { protocolVersion: string } };
    assert.equal(initJson.result.protocolVersion, MCP_PROTOCOL_VERSION);

    const notifRes = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    });
    assert.equal(notifRes.status, 202);

    const toolsRes = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
    });
    const toolsJson = (await toolsRes.json()) as { result: { tools: { name: string }[] } };
    assert.ok(toolsJson.result.tools.some(t => t.name === 'flora_generate_3d_asset'));

    const callRes = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'flora_generate_3d_asset',
          arguments: { species: 'basil', lod: 2, format: 'glb', seed: 'MCP-BASIL-1' },
        },
      }),
    });
    assert.equal(callRes.status, 200);
    const callJson = (await callRes.json()) as {
      result: { structuredContent: { downloadUrl: string; filename: string } };
    };
    assert.ok(callJson.result.structuredContent.downloadUrl.includes('/api/v1/artifacts/'));

    // Download generated binary via MCP returned URL
    const dlRes = await fetch(callJson.result.structuredContent.downloadUrl);
    assert.equal(dlRes.status, 200);
    assert.equal(validateGlbBuffer(await dlRes.arrayBuffer()).valid, true);
  } finally {
    await srv.close();
  }
});

test('Bearer API key protection enforces 401 when FLORA_API_KEY is configured and allows authorized requests', async () => {
  const srv = await startTestApiServer({ apiKey: 'test-secret-token-123' });
  try {
    const unauth = await fetch(`${srv.baseUrl}/api/v1/catalog`);
    assert.equal(unauth.status, 401);

    const wrongKey = await fetch(`${srv.baseUrl}/api/v1/catalog`, {
      headers: { Authorization: 'Bearer wrong-token' },
    });
    assert.equal(wrongKey.status, 401);

    const okRes = await fetch(`${srv.baseUrl}/api/v1/catalog?category=shrubs`, {
      headers: {
        Authorization: 'Bearer test-secret-token-123',
        Origin: 'https://untrusted.example.com',
      },
    });
    assert.equal(okRes.status, 200);
    // Authenticated endpoint must not emit wildcard or arbitrary CORS origin
    assert.equal(okRes.headers.get('access-control-allow-origin'), null);

    // Direct MCP handler unit check for resources/read
    const store = new EphemeralArtifactStore();
    const resRead = await handleMcpJsonRpcMessage(
      { jsonrpc: '2.0', id: 9, method: 'resources/read', params: { uri: 'flora://presets' } },
      { artifactStore: store },
    );
    assert.ok(resRead?.result);
  } finally {
    await srv.close();
  }
});
