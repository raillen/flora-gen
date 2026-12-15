import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';
import { createFloraApiRouter } from '../src/api/express-router';
import { FloraGenApiError, FloraGenClient } from '../src/api/flora-client';
import { inspectPngHeader } from '../src/api/png-encoder';
import {
  generatePythonSdkSource,
  generateTypeScriptSdkSource,
  sanitizeSdkBaseUrl,
} from '../src/api/sdk-generator';
import { validateGlbBuffer } from '../src/export/glb-validator';
import {
  MAP_PALETTE_ITEMS,
  appendMapPlacement,
  biomePresets,
  createMapCompositionRecipe,
} from '../src/model/assets/biome-composer';
import {
  BIOME_SHARE_PREFIX,
  MAX_BIOME_SHARE_TOKEN_LENGTH,
  buildBiomeShareUrl,
  decodeBiomeShareToken,
  encodeBiomeShareToken,
  extractBiomeShareTokenFromUrl,
} from '../src/model/assets/biome-share';

async function startTestV13Server(options?: { apiKey?: string }) {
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

test('biome-share encodes all 4 presets compactly and round-trips custom edited scenes losslessly', () => {
  for (const preset of biomePresets) {
    const recipe = createMapCompositionRecipe(preset, `SHARE-${preset.toUpperCase()}`);
    const built = buildBiomeShareUrl(recipe, 'https://flora.example.com');
    assert.equal(built.compactPresetMode, true);
    assert.ok(built.token.startsWith(BIOME_SHARE_PREFIX));
    assert.ok(built.token.length < 180, `Expected compact preset token < 180 chars, got ${built.token.length}`);

    const extracted = extractBiomeShareTokenFromUrl(built.url);
    assert.equal(extracted, built.token);

    const decoded = decodeBiomeShareToken(extracted);
    assert.equal(decoded.preset, recipe.preset);
    assert.equal(decoded.seed, recipe.seed);
    assert.equal(decoded.placements.length, recipe.placements.length);
  }

  // Custom edited scene with planted item, climate condition, growth age, and cartoon style
  let custom = createMapCompositionRecipe('flower-garden', 'CUSTOM-09', 'cartoon');
  custom = {
    ...custom,
    lod: 2,
    environmentCondition: 'snow',
    forestAgeYears: 75,
    showGround: false,
  };
  const oakItem = MAP_PALETTE_ITEMS.find(i => i.id === 'tree:oak')!;
  custom = appendMapPlacement(custom, oakItem.asset, 2.35, -1.75);
  const planted = custom.placements[custom.placements.length - 1]!;

  const builtCustom = buildBiomeShareUrl(custom);
  assert.equal(builtCustom.compactPresetMode, false);
  const decodedCustom = decodeBiomeShareToken(builtCustom.token);
  assert.equal(decodedCustom.style, 'cartoon');
  assert.equal(decodedCustom.lod, 2);
  assert.equal(decodedCustom.environmentCondition, 'snow');
  assert.equal(decodedCustom.forestAgeYears, 75);
  assert.equal(decodedCustom.showGround, false);
  assert.equal(decodedCustom.placements.length, custom.placements.length);
  const last = decodedCustom.placements[decodedCustom.placements.length - 1]!;
  assert.equal(last.asset.kind, 'tree');
  assert.equal(last.x, 2.35);
  assert.equal(last.z, -1.75);
  assert.equal(last.seed, planted.seed);
});

test('biome-share rejects tampered, oversized, XSS-seeded, and prototype-pollution tokens', () => {
  assert.throws(() => decodeBiomeShareToken('bad_prefix_123'), /Prefixo/);
  assert.throws(() => decodeBiomeShareToken(`${BIOME_SHARE_PREFIX}!!!invalid!!!`), /inválido/);
  assert.throws(
    () => decodeBiomeShareToken(`${BIOME_SHARE_PREFIX}${'A'.repeat(MAX_BIOME_SHARE_TOKEN_LENGTH + 10)}`),
    /limite/,
  );

  // Prototype pollution payload (raw JSON string so "__proto__" is an own key in JSON)
  const protoJson = '{"__proto__":{"polluted":true},"v":1}';
  const protoToken = `${BIOME_SHARE_PREFIX}${Buffer.from(protoJson, 'utf8').toString('base64url')}`;
  assert.throws(() => decodeBiomeShareToken(protoToken), /Chaves proibidas/);

  // Unsafe HTML characters in seed
  const xssRecipe = createMapCompositionRecipe('flower-garden', 'SAFE-1');
  assert.throws(
    () => encodeBiomeShareToken({ ...xssRecipe, seed: '"><script>alert(1)</script>' }),
    /Seed inválida/,
  );

  // Hash URL extraction
  const validToken = encodeBiomeShareToken(createMapCompositionRecipe('mixed-forest', 'HASH-1'));
  assert.equal(extractBiomeShareTokenFromUrl(`/?props=composer#biome=${validToken}`), validToken);
});

test('SDK generator sanitizes untrusted base URLs and emits valid TypeScript and Python client sources', () => {
  assert.equal(sanitizeSdkBaseUrl('https://studio.floragen.dev:8443/'), 'https://studio.floragen.dev:8443');
  assert.equal(sanitizeSdkBaseUrl('javascript:alert(1)'), 'http://localhost:3000');
  assert.equal(sanitizeSdkBaseUrl("http://evil.com'; process.exit(1); //"), 'http://localhost:3000');
  assert.equal(sanitizeSdkBaseUrl('http://evil.com"\nimport os'), 'http://localhost:3000');

  const tsSdk = generateTypeScriptSdkSource('https://api.floragen.local:3000');
  assert.ok(tsSdk.includes('export class FloraGenClient'));
  assert.ok(tsSdk.includes("'https://api.floragen.local:3000'"));
  assert.ok(tsSdk.includes('createBiomeShareLink'));

  const pySdk = generatePythonSdkSource('https://api.floragen.local:3000');
  assert.ok(pySdk.includes('class FloraGenClient:'));
  assert.ok(pySdk.includes('"https://api.floragen.local:3000"'));
  assert.ok(pySdk.includes('def save_biome_glb('));
  assert.ok(pySdk.includes('def create_biome_share_link('));
});

test('FloraGenClient TypeScript SDK, SDK download routes, Biome Share routes, MCP v1.3.0, and API key auth work end-to-end', async () => {
  const srv = await startTestV13Server();
  try {
    const client = new FloraGenClient({ baseUrl: srv.baseUrl });

    const health = await client.health();
    assert.equal(health.version, '1.4.0');

    const biomes = await client.listBiomes();
    assert.equal((biomes.presets as unknown[]).length, 4);

    // 3D GLB via typed SDK
    const glb = await client.generate3d({ species: 'sunflower', lod: 2, format: 'glb', seed: 'SDK-TS-1' });
    assert.equal(glb.mimeType, 'model/gltf-binary');
    assert.equal(validateGlbBuffer(new Uint8Array(glb.bytes).buffer).valid, true);

    // 2.5D PNG via typed SDK
    const png = await client.generate25d({
      mode: 'game-sprites',
      species: 'sunflower',
      lod: 2,
      styleId: 'isometric-2to1',
      directions: 2,
      animFrames: 1,
      frameResolution: 32,
      outputFormat: 'png',
    });
    assert.equal(png.mimeType, 'image/png');
    assert.equal(inspectPngHeader(png.bytes).valid, true);

    // Biome share encode & decode via typed SDK
    const share = await client.createBiomeShareLink({
      preset: 'vegetable-farm',
      seed: 'SDK-SHARE-1',
      density: 0.6,
      environmentCondition: 'moss',
    });
    assert.ok(share.token.startsWith(BIOME_SHARE_PREFIX));
    assert.ok(share.shareUrl.includes('?props=composer&biome='));
    assert.equal(share.preset, 'vegetable-farm');

    const decoded = await client.decodeBiomeShareToken(share.token);
    assert.equal(decoded.recipe.preset, 'vegetable-farm');
    assert.equal(decoded.recipe.environmentCondition, 'moss');

    // Downloadable TypeScript & Python SDK endpoints
    const tsRes = await fetch(`${srv.baseUrl}/api/v1/sdk/typescript`);
    assert.equal(tsRes.status, 200);
    assert.ok(tsRes.headers.get('content-disposition')?.includes('flora-gen-client.ts'));
    const tsBody = await tsRes.text();
    assert.ok(tsBody.includes('export class FloraGenClient'));

    const pyRes = await fetch(`${srv.baseUrl}/api/v1/sdk/python`);
    assert.equal(pyRes.status, 200);
    assert.ok(pyRes.headers.get('content-disposition')?.includes('flora_gen_client.py'));
    const pyBody = await pyRes.text();
    assert.ok(pyBody.includes('class FloraGenClient:'));

    // MCP v1.3.0: flora_create_biome_share_link tool + flora://sdk-typescript & flora://sdk-python resources
    const mcpShareRes = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 21,
        method: 'tools/call',
        params: {
          name: 'flora_create_biome_share_link',
          arguments: { preset: 'fruit-orchard', seed: 'MCP-ORCH-1' },
        },
      }),
    });
    const mcpShareJson = (await mcpShareRes.json()) as {
      result: { isError?: boolean; structuredContent: { token: string; shareUrl: string } };
    };
    assert.notEqual(mcpShareJson.result.isError, true);
    assert.ok(mcpShareJson.result.structuredContent.token.startsWith(BIOME_SHARE_PREFIX));

    const mcpSdkPyRes = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 22,
        method: 'resources/read',
        params: { uri: 'flora://sdk-python' },
      }),
    });
    const mcpSdkPyJson = (await mcpSdkPyRes.json()) as {
      result: { contents: Array<{ mimeType: string; text: string }> };
    };
    assert.equal(mcpSdkPyJson.result.contents[0]!.mimeType, 'text/x-python');
    assert.ok(mcpSdkPyJson.result.contents[0]!.text.includes('class FloraGenClient:'));
  } finally {
    await srv.close();
  }

  // API key auth enforcement on v1.3.0 endpoints + FloraGenClient Bearer header
  const secured = await startTestV13Server({ apiKey: 'test-v13-secret' });
  try {
    const unauthClient = new FloraGenClient({ baseUrl: secured.baseUrl });
    await assert.rejects(
      () => unauthClient.createBiomeShareLink({ preset: 'flower-garden' }),
      err => err instanceof FloraGenApiError && err.status === 401,
    );

    const unauthSdkTs = await fetch(`${secured.baseUrl}/api/v1/sdk/typescript`);
    assert.equal(unauthSdkTs.status, 401);
    const unauthSdkPy = await fetch(`${secured.baseUrl}/api/v1/sdk/python`);
    assert.equal(unauthSdkPy.status, 401);

    const authClient = new FloraGenClient({ baseUrl: secured.baseUrl, apiKey: 'test-v13-secret' });
    const okShare = await authClient.createBiomeShareLink({ preset: 'flower-garden' });
    assert.ok(okShare.token.startsWith(BIOME_SHARE_PREFIX));
  } finally {
    await secured.close();
  }
});
