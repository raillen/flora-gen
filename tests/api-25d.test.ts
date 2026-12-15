import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import express from 'express';
import { createFloraApiRouter } from '../src/api/express-router';
import {
  FLORA_25D_MODES,
  FLORA_25D_OUTPUT_FORMATS,
  generateFlora25dAsset,
  list25dPresetsAndStyles,
} from '../src/api/flora-25d-engine';
import { encodeRgbaToPng, inspectPngHeader } from '../src/api/png-encoder';

async function startTest25dServer(options?: { apiKey?: string }) {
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

test('pure PNG encoder writes valid RGBA8888 PNG headers and inspectPngHeader verifies integrity', () => {
  const width = 16;
  const height = 12;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    rgba[i * 4] = (i * 17) & 255;
    rgba[i * 4 + 1] = 180;
    rgba[i * 4 + 2] = 64;
    rgba[i * 4 + 3] = 255;
  }

  const png = encodeRgbaToPng(rgba, width, height);
  const info = inspectPngHeader(png);
  assert.equal(info.valid, true);
  assert.equal(info.width, width);
  assert.equal(info.height, height);
  assert.equal(png[24], 8);
  assert.equal(png[25], 6);

  assert.equal(inspectPngHeader(new Uint8Array([1, 2, 3, 4])).valid, false);
});

test('list25dPresetsAndStyles exposes 10 game sprite styles, 5 sprite stack presets, and 5 impostor presets', () => {
  const catalog = list25dPresetsAndStyles();
  assert.equal(catalog.gameSpriteStyles.length, 10);
  assert.equal(catalog.spriteStackPresets.length, 5);
  assert.equal(catalog.impostorPresets.length, 5);
  assert.ok(catalog.gameSpriteStyles.some(s => s.id === 'isometric-2to1'));
  assert.ok(catalog.spriteStackPresets.some(p => p.id === 'classic-25d-32'));
  assert.ok(catalog.impostorPresets.some(p => p.id === 'hd2d-turntable-16'));
  assert.deepEqual([...FLORA_25D_MODES], ['game-sprites', 'sprite-stack', 'impostor']);
  assert.deepEqual([...FLORA_25D_OUTPUT_FORMATS], ['zip', 'png', 'manifest']);
});

test('headless 2.5D engine renders valid PNG, ZIP, and Manifest outputs for Game Sprites, Sprite Stacking, and Impostor across botanical pipelines', async () => {
  // 1. Game Sprites (flower prop, isometric 2:1, pixel art + normal map, PNG & ZIP)
  const spritePng = await generateFlora25dAsset({
    mode: 'game-sprites',
    species: 'sunflower',
    seed: 'API-25D-SPRITE-1',
    lod: 2,
    styleId: 'isometric-2to1',
    directions: 2,
    animFrames: 4,
    frameResolution: 48,
    pixelArtMode: true,
    outlinePixels: 1,
    outputFormat: 'png',
  });
  assert.equal(spritePng.mimeType, 'image/png');
  assert.equal(spritePng.frameCount, 8);
  const spriteHeader = inspectPngHeader(spritePng.bytes);
  assert.equal(spriteHeader.valid, true);
  assert.equal(spriteHeader.width, spritePng.sheetWidth);
  assert.equal(spriteHeader.height, spritePng.sheetHeight);
  assert.ok(spritePng.byteLength > 200, 'Rendered spritesheet PNG should not be empty');

  const spriteZip = await generateFlora25dAsset({
    mode: 'game-sprites',
    species: 'sunflower',
    seed: 'API-25D-SPRITE-1',
    lod: 2,
    styleId: 'topdown-rpg-45',
    directions: 2,
    animFrames: 1,
    frameResolution: 48,
    includeNormalMap: true,
    outputFormat: 'zip',
  });
  assert.equal(spriteZip.mimeType, 'application/zip');
  assert.equal(spriteZip.bytes[0], 0x50);
  assert.equal(spriteZip.bytes[1], 0x4b);
  const spriteZipText = new TextDecoder('latin1').decode(spriteZip.bytes);
  assert.ok(spriteZipText.includes('-topdown-rpg-45-preview.html'));
  assert.ok(spriteZipText.includes('README-GAME-SPRITES.md'));
  assert.ok(spriteZipText.includes('-normal.png'));

  // 2. Sprite Stacking 2.5D (tree LOD2, PNG & ZIP)
  const stackPng = await generateFlora25dAsset({
    mode: 'sprite-stack',
    species: 'oak',
    seed: 'API-25D-STACK-1',
    lod: 2,
    sliceCount: 12,
    sliceResolution: 32,
    sheetLayout: 'horizontal-strip',
    outputFormat: 'png',
  });
  assert.equal(stackPng.mimeType, 'image/png');
  assert.equal(stackPng.frameCount, 12);
  const stackHeader = inspectPngHeader(stackPng.bytes);
  assert.equal(stackHeader.valid, true);
  assert.equal(stackHeader.width, 12 * 32);
  assert.equal(stackHeader.height, 32);

  const stackZip = await generateFlora25dAsset({
    mode: 'sprite-stack',
    species: 'azalea',
    seed: 'API-25D-STACK-2',
    lod: 2,
    sliceCount: 8,
    sliceResolution: 32,
    outputFormat: 'zip',
  });
  assert.equal(stackZip.bytes[0], 0x50);
  assert.equal(stackZip.bytes[1], 0x4b);
  const stackZipText = new TextDecoder('latin1').decode(stackZip.bytes);
  assert.ok(stackZipText.includes('preview-spritestack.html'));
  assert.ok(stackZipText.includes('README-SPRITE-STACKING.md'));

  // 3. Multiview Impostor 2.5D / LOD3 (3-channel Albedo + Normal + Depth ZIP + Manifest)
  const impostorZip = await generateFlora25dAsset({
    mode: 'impostor',
    species: 'sunflower',
    seed: 'API-25D-IMP-1',
    lod: 2,
    preset: 'hd2d-turntable-16',
    gridCols: 2,
    gridRows: 2,
    frameResolution: 48,
    outputFormat: 'zip',
  });
  assert.equal(impostorZip.mimeType, 'application/zip');
  assert.equal(impostorZip.frameCount, 4);
  assert.equal(impostorZip.sheetWidth, 96);
  assert.equal(impostorZip.sheetHeight, 96);
  assert.equal(impostorZip.bytes[0], 0x50);
  assert.equal(impostorZip.bytes[1], 0x4b);
  const impostorZipText = new TextDecoder('latin1').decode(impostorZip.bytes);
  assert.ok(impostorZipText.includes('README-ENGINE-INTEGRATION.md'));
  assert.ok(impostorZipText.includes('-albedo.png'));
  assert.ok(impostorZipText.includes('-normal.png'));
  assert.ok(impostorZipText.includes('-depth.png'));

  const impostorManifest = await generateFlora25dAsset({
    mode: 'impostor',
    species: 'sunflower',
    lod: 2,
    gridCols: 2,
    gridRows: 2,
    frameResolution: 48,
    outputFormat: 'manifest',
  });
  assert.equal(impostorManifest.mimeType, 'application/json; charset=utf-8');
  const parsedManifest = JSON.parse(new TextDecoder().decode(impostorManifest.bytes)) as {
    schema: string;
    gridCols: number;
    gridRows: number;
    atlasWidth: number;
    atlasHeight: number;
  };
  assert.equal(parsedManifest.schema, 'flora-gen-impostor');
  assert.equal(parsedManifest.gridCols, 2);
  assert.equal(parsedManifest.gridRows, 2);
  assert.equal(parsedManifest.atlasWidth, 96);
  assert.equal(parsedManifest.atlasHeight, 96);
});

test('2.5D engine enforces input validation and DoS resolution/cell bounds', async () => {
  await assert.rejects(
    () => generateFlora25dAsset({ mode: 'invalid-mode', species: 'oak' }),
    /Modo 2\.5D inválido/,
  );
  await assert.rejects(
    () => generateFlora25dAsset({ mode: 'game-sprites', species: 'oak', outputFormat: 'gif' }),
    /Formato de saída 2\.5D inválido/,
  );
  await assert.rejects(
    () =>
      generateFlora25dAsset({
        mode: 'game-sprites',
        species: 'sunflower',
        directions: 16,
        animFrames: 8,
        frameResolution: 64,
        outputFormat: 'png',
      }),
    /excede o limite/,
  );
});

test('Express REST API, OpenAPI 3.1, MCP HTTP, and API key auth work end-to-end for 2.5D pipelines', async () => {
  const srv = await startTest25dServer();
  try {
    // OpenAPI 3.1 includes v1.1.0 2.5D paths
    const openapiRes = await fetch(`${srv.baseUrl}/api/v1/openapi.json`);
    assert.equal(openapiRes.status, 200);
    const openapi = (await openapiRes.json()) as {
      info: { version: string };
      paths: Record<string, unknown>;
    };
    assert.equal(openapi.info.version, '1.4.0');
    assert.ok('/api/v1/25d/presets' in openapi.paths);
    assert.ok('/api/v1/generate-25d' in openapi.paths);

    // GET /api/v1/25d/presets
    const presetsRes = await fetch(`${srv.baseUrl}/api/v1/25d/presets`);
    assert.equal(presetsRes.status, 200);
    const presets = (await presetsRes.json()) as {
      gameSpriteStyles: unknown[];
      spriteStackPresets: unknown[];
      impostorPresets: unknown[];
    };
    assert.equal(presets.gameSpriteStyles.length, 10);
    assert.equal(presets.spriteStackPresets.length, 5);
    assert.equal(presets.impostorPresets.length, 5);

    // POST /api/v1/generate-25d (direct binary PNG)
    const pngRes = await fetch(`${srv.baseUrl}/api/v1/generate-25d`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'game-sprites',
        species: 'sunflower',
        lod: 2,
        styleId: 'sidescroll-0',
        directions: 2,
        animFrames: 1,
        frameResolution: 48,
        outputFormat: 'png',
      }),
    });
    assert.equal(pngRes.status, 200);
    assert.equal(pngRes.headers.get('content-type'), 'image/png');
    assert.equal(pngRes.headers.get('x-flora-25d-mode'), 'game-sprites');
    const pngBuf = new Uint8Array(await pngRes.arrayBuffer());
    assert.equal(inspectPngHeader(pngBuf).valid, true);

    // POST /api/v1/generate-25d (JSON mode -> download ephemeral ZIP artifact)
    const jsonRes = await fetch(`${srv.baseUrl}/api/v1/generate-25d`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'sprite-stack',
        species: 'basil',
        lod: 2,
        sliceCount: 8,
        sliceResolution: 32,
        outputFormat: 'zip',
        responseMode: 'json',
      }),
    });
    assert.equal(jsonRes.status, 200);
    const jsonData = (await jsonRes.json()) as {
      downloadPath: string;
      filename: string;
      frameCount: number;
    };
    assert.equal(jsonData.frameCount, 8);
    assert.ok(jsonData.filename.endsWith('.zip'));

    const dlRes = await fetch(`${srv.baseUrl}${jsonData.downloadPath}`);
    assert.equal(dlRes.status, 200);
    const zipBytes = new Uint8Array(await dlRes.arrayBuffer());
    assert.equal(zipBytes[0], 0x50);
    assert.equal(zipBytes[1], 0x4b);

    // MCP HTTP: tools/list has 13 tools and resources/read works for flora://25d-presets
    const toolsRes = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    assert.equal(toolsRes.status, 200);
    const toolsPayload = (await toolsRes.json()) as { result: { tools: Array<{ name: string }> } };
    assert.equal(toolsPayload.result.tools.length, 18);
    assert.ok(toolsPayload.result.tools.some(t => t.name === 'flora_generate_25d_sprites'));
    assert.ok(toolsPayload.result.tools.some(t => t.name === 'flora_generate_sprite_stack'));
    assert.ok(toolsPayload.result.tools.some(t => t.name === 'flora_generate_impostor'));

    const mcpCallRes = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'flora_generate_25d_sprites',
          arguments: {
            species: 'sunflower',
            lod: 2,
            styleId: 'isometric-2to1',
            directions: 2,
            animFrames: 1,
            frameResolution: 48,
            outputFormat: 'png',
          },
        },
      }),
    });
    assert.equal(mcpCallRes.status, 200);
    const mcpCallData = (await mcpCallRes.json()) as {
      result: { isError?: boolean; structuredContent: { downloadUrl: string; filename: string } };
    };
    assert.notEqual(mcpCallData.result.isError, true);
    assert.ok(mcpCallData.result.structuredContent.downloadUrl.includes('/api/v1/artifacts/'));

    const resRead = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'resources/read',
        params: { uri: 'flora://25d-presets' },
      }),
    });
    assert.equal(resRead.status, 200);
    const resReadData = (await resRead.json()) as {
      result: { contents: Array<{ text: string }> };
    };
    const parsed25dRes = JSON.parse(resReadData.result.contents[0]!.text) as {
      gameSpriteStyles: unknown[];
    };
    assert.equal(parsed25dRes.gameSpriteStyles.length, 10);
  } finally {
    await srv.close();
  }

  // Verify optional FLORA_API_KEY auth on 2.5D endpoints
  const secured = await startTest25dServer({ apiKey: 'test-25d-secret-key' });
  try {
    const unauth = await fetch(`${secured.baseUrl}/api/v1/25d/presets`);
    assert.equal(unauth.status, 401);

    const authOk = await fetch(`${secured.baseUrl}/api/v1/25d/presets`, {
      headers: { Authorization: 'Bearer test-25d-secret-key' },
    });
    assert.equal(authOk.status, 200);
  } finally {
    await secured.close();
  }
});
