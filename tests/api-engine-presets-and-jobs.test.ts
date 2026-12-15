import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import test from 'node:test';
import express from 'express';
import { EphemeralArtifactStore } from '../src/api/artifact-store';
import { createFloraApiRouter } from '../src/api/express-router';
import { FloraGenClient } from '../src/api/flora-client';
import {
  ENGINE_PRESET_IDS,
  generateFloraEnginePackZip,
  listEnginePresetsCatalog,
} from '../src/api/flora-engine-pack';
import {
  AsyncJobManager,
  isPrivateOrReservedIp,
  signWebhookPayload,
  validateWebhookUrl,
} from '../src/api/job-queue';
import {
  buildEngineSidecarFiles,
  deterministicUnityGuid,
} from '../src/export/engine-presets';
import { generatePythonSdkSource, generateTypeScriptSdkSource } from '../src/api/sdk-generator';

async function startTestServer(options?: {
  readonly apiKey?: string;
  readonly webhookSecret?: string;
  readonly allowLoopbackWebhooksForTests?: boolean;
}): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const artifactStore = new EphemeralArtifactStore();
  const jobManager = new AsyncJobManager({
    artifactStore,
    webhookSecret: options?.webhookSecret,
    allowLoopbackWebhooksForTests: options?.allowLoopbackWebhooksForTests,
  });
  const app = express();
  app.use(
    createFloraApiRouter({
      artifactStore,
      jobManager,
      apiKey: options?.apiKey,
    }),
  );
  const server = await new Promise<ReturnType<typeof app.listen>>(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Falha ao obter porta de teste.');
  }
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>((resolve, reject) => server.close(err => (err ? reject(err) : resolve()))),
  };
}

function readZipEntryNames(zipBytes: Uint8Array): string[] {
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  const decoder = new TextDecoder();
  const names: string[] = [];
  let offset = 0;
  while (offset + 30 <= zipBytes.byteLength) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const compressedSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    names.push(decoder.decode(zipBytes.subarray(nameStart, nameStart + nameLen)));
    offset = nameStart + nameLen + extraLen + compressedSize;
  }
  return names;
}

test('pure engine-presets emits deterministic Godot 4 .tscn, Unity .meta/C#, and Unreal 5 Python sidecars', () => {
  const dummyManifest = {
    schema: 'flora-gen-manifest',
    schemaVersion: 1,
    assetId: 'tree-oak',
    category: 'trees',
    speciesId: 'oak',
    seed: 'ENGINE-TEST-1',
    style: 'faceted',
    lod: 0,
    geometry: { triangles: 1200, vertices: 800, meshCount: 2 },
    bounds: { min: [-1, 0, -1], max: [1, 5, 1], size: [2, 5, 2], center: [0, 2.5, 0] },
    collision: {
      capsules: [{ start: [0, 0, 0], end: [0, 2.4, 0], radius: 0.25 }],
    },
    lodFiles: [],
  } as unknown as Parameters<typeof buildEngineSidecarFiles>[0]['manifest'];

  const capsules = [
    {
      id: 'trunk-0',
      role: 'trunk' as const,
      start: [0, 0, 0] as const,
      end: [0, 2.4, 0] as const,
      radius: 0.25,
    },
  ];

  // Godot 4
  const godotFiles = buildEngineSidecarFiles({
    engine: 'godot4',
    baseFilename: 'oak-hero',
    species: 'oak',
    category: 'trees',
    seed: 'ENGINE-TEST-1',
    style: 'faceted',
    lodFiles: [{ lod: 0, filename: 'oak-hero-lod0.glb', triangles: 1200 }],
    manifest: dummyManifest,
    capsules,
  });
  const tscn = godotFiles.find(f => f.path === 'scenes/oak-hero.tscn');
  assert.ok(tscn);
  assert.ok(tscn.content.includes('[gd_scene'));
  assert.ok(tscn.content.includes('CapsuleShape3D'));
  assert.ok(tscn.content.includes('res://assets/oak-hero/oak-hero-lod0.glb'));

  // Unity
  const unityFiles = buildEngineSidecarFiles({
    engine: 'unity',
    baseFilename: 'oak-hero',
    species: 'oak',
    category: 'trees',
    seed: 'ENGINE-TEST-1',
    style: 'faceted',
    lodFiles: [{ lod: 0, filename: 'oak-hero-lod0.glb', triangles: 1200 }],
    manifest: dummyManifest,
    capsules,
  });
  const meta = unityFiles.find(f => f.path.endsWith('.glb.meta'));
  const importerCs = unityFiles.find(f => f.path.endsWith('FloraGenUnityImporter.cs'));
  assert.ok(meta && meta.content.includes('guid: '));
  assert.equal(deterministicUnityGuid('same-key'), deterministicUnityGuid('same-key'));
  assert.equal(deterministicUnityGuid('same-key').length, 32);
  assert.ok(importerCs && importerCs.content.includes('LODGroup') && importerCs.content.includes('CapsuleCollider'));

  // Unreal Engine 5
  const ue5Files = buildEngineSidecarFiles({
    engine: 'unreal5',
    baseFilename: 'oak-hero',
    species: 'oak',
    category: 'trees',
    seed: 'ENGINE-TEST-1',
    style: 'faceted',
    lodFiles: [{ lod: 0, filename: 'oak-hero-lod0.glb', triangles: 1200 }],
    manifest: dummyManifest,
    capsules,
  });
  const pyScript = ue5Files.find(f => f.path === 'Scripts/import_flora_ue5.py');
  const ue5Manifest = ue5Files.find(f => f.path.endsWith('flora-engine-manifest.json'));
  assert.ok(pyScript && pyScript.content.includes('import unreal') && pyScript.content.includes('AssetImportTask'));
  assert.ok(ue5Manifest);
  const parsedManifest = JSON.parse(ue5Manifest.content) as {
    conventions: { upAxis: string; unitScale: number };
    colliders: Array<{ center: [number, number, number]; radius: number }>;
  };
  assert.equal(parsedManifest.conventions.upAxis, 'Z');
  assert.equal(parsedManifest.conventions.unitScale, 100);
  // Capsule centered at Y=1.2m -> UE5 Z=120cm, radius=0.25m -> 25cm
  assert.equal(parsedManifest.colliders[0]?.center[2], 120);
  assert.equal(parsedManifest.colliders[0]?.radius, 25);
});

test('headless generateFloraEnginePackZip builds valid ZIP archives for Godot 4, Unity, and Unreal Engine 5', async () => {
  const catalog = listEnginePresetsCatalog();
  assert.equal(catalog.engines.length, 3);
  assert.deepEqual(ENGINE_PRESET_IDS, ['godot4', 'unity', 'unreal5']);

  for (const engine of ENGINE_PRESET_IDS) {
    const pack = await generateFloraEnginePackZip({
      engine,
      species: 'sunflower',
      seed: `ENG-${engine}`,
      lod: 1,
      includeMultiLod: false,
    });
    assert.equal(pack.engine, engine);
    assert.equal(pack.mimeType, 'application/zip');
    assert.ok(pack.byteLength > 500);
    // PKZIP signature PK\x03\x04
    assert.equal(pack.bytes[0], 0x50);
    assert.equal(pack.bytes[1], 0x4b);

    const entries = readZipEntryNames(pack.bytes);
    assert.ok(entries.some(e => e.endsWith('-lod1.glb')));
    assert.ok(entries.some(e => e.endsWith('flora-engine-manifest.json')));
    if (engine === 'godot4') {
      assert.ok(entries.some(e => e.endsWith('.tscn')));
    } else if (engine === 'unity') {
      assert.ok(entries.some(e => e.endsWith('.glb.meta')));
      assert.ok(entries.some(e => e.endsWith('FloraGenUnityImporter.cs')));
    } else {
      assert.ok(entries.some(e => e === 'Scripts/import_flora_ue5.py'));
    }
  }

  await assert.rejects(
    () => generateFloraEnginePackZip({ engine: 'cryengine', species: 'oak' }),
    /Engine inválida/,
  );
});

test('webhook URL validator enforces HTTPS, allowlist, and blocks private/loopback/metadata IPs & DNS rebinding', async () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('10.20.30.40'), true);
  assert.equal(isPrivateOrReservedIp('172.16.0.5'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('93.184.216.34'), false);

  await assert.rejects(() => validateWebhookUrl('http://hooks.example.com/cb'), /HTTPS/);
  await assert.rejects(() => validateWebhookUrl('https://user:pass@hooks.example.com/cb'), /credenciais/);
  await assert.rejects(() => validateWebhookUrl('https://localhost/cb'), /locais ou internos/);
  await assert.rejects(() => validateWebhookUrl('https://metadata.google.internal/computeMetadata'), /locais ou internos/);
  await assert.rejects(() => validateWebhookUrl('https://127.0.0.1/cb'), /privados/);
  await assert.rejects(() => validateWebhookUrl('https://169.254.169.254/latest/meta-data'), /privados/);
  await assert.rejects(() => validateWebhookUrl('https://10.0.0.5/cb'), /privados/);

  // DNS resolution pointing to private IP must be blocked
  await assert.rejects(
    () =>
      validateWebhookUrl('https://rebind.example.com/hook', {
        lookupImpl: async () => [{ address: '169.254.169.254' }],
      }),
    /privado ou reservado/,
  );

  // Allowlist enforcement
  await assert.rejects(
    () =>
      validateWebhookUrl('https://evil.example.com/hook', {
        allowedHosts: ['trusted.example.com'],
        lookupImpl: async () => [{ address: '93.184.216.34' }],
      }),
    /FLORA_WEBHOOK_ALLOWLIST/,
  );

  // Valid public HTTPS host with public DNS IP succeeds
  const okUrl = await validateWebhookUrl('https://trusted.example.com/flora-hook', {
    allowedHosts: ['trusted.example.com'],
    lookupImpl: async () => [{ address: '93.184.216.34' }],
  });
  assert.equal(okUrl, 'https://trusted.example.com/flora-hook');
});

test('REST API v1.4.0, FloraGenClient, MCP (18 tools / 8 resources), Async Jobs, HMAC-signed Webhooks, and Auth work end-to-end', async () => {
  // Spin up a local webhook receiver to verify HMAC-SHA256 signature and payload delivery
  const webhookSecret = 'whsec-test-flora-v140';
  const receivedCallbacks: Array<{
    readonly signature: string | undefined;
    readonly timestamp: string | undefined;
    readonly event: string | undefined;
    readonly rawBody: string;
  }> = [];

  const webhookServer = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    req.on('data', chunk => chunks.push(Buffer.from(chunk)));
    req.on('end', () => {
      const rawBody = Buffer.concat(chunks).toString('utf8');
      if (req.url === '/redirect') {
        res.statusCode = 302;
        res.setHeader('Location', 'http://127.0.0.1:1/secret');
        res.end();
        return;
      }
      receivedCallbacks.push({
        signature: typeof req.headers['x-flora-signature-256'] === 'string' ? req.headers['x-flora-signature-256'] : undefined,
        timestamp: typeof req.headers['x-flora-timestamp'] === 'string' ? req.headers['x-flora-timestamp'] : undefined,
        event: typeof req.headers['x-flora-event'] === 'string' ? req.headers['x-flora-event'] : undefined,
        rawBody,
      });
      res.statusCode = 200;
      res.end('ok');
    });
  });

  await new Promise<void>(resolve => webhookServer.listen(0, '127.0.0.1', () => resolve()));
  const whAddr = webhookServer.address();
  assert.ok(whAddr && typeof whAddr !== 'string');
  const webhookBase = `http://127.0.0.1:${whAddr.port}`;

  const srv = await startTestServer({
    webhookSecret,
    allowLoopbackWebhooksForTests: true,
  });

  try {
    const client = new FloraGenClient({ baseUrl: srv.baseUrl });

    // 1. Health & Engine Presets catalog
    const health = await client.health();
    assert.equal(health.version, '1.4.0');
    assert.deepEqual(health.engines, ['godot4', 'unity', 'unreal5']);

    const engines = await client.listEngines();
    assert.equal((engines.engines as unknown[]).length, 3);

    // 2. Direct binary Engine Pack download via FloraGenClient
    const godotPack = await client.generateEnginePack({
      engine: 'godot4',
      species: 'sunflower',
      seed: 'SDK-ENG-01',
      lod: 1,
      includeMultiLod: false,
    });
    assert.equal(godotPack.bytes[0], 0x50);
    assert.equal(godotPack.bytes[1], 0x4b);
    assert.ok(godotPack.filename.endsWith('.zip'));

    // 3. Submit Async Job with signed webhook callback
    const submitted = await client.submitJob({
      type: 'engine-pack',
      payload: {
        engine: 'unity',
        species: 'rose',
        seed: 'JOB-UNITY-01',
        lod: 1,
        includeMultiLod: false,
      },
      webhookUrl: `${webhookBase}/callback`,
    });
    const jobId = String(submitted.job.id);
    assert.match(jobId, /^[a-f0-9]{24}$/);

    // Wait for completion + webhook delivery
    const completed = await client.waitForJob(jobId, { pollIntervalMs: 50, timeoutMs: 20_000 });
    assert.equal(completed.status, 'completed');
    const result = completed.result as { downloadPath: string; filename: string; byteLength: number };
    assert.ok(result.downloadPath.startsWith('/api/v1/artifacts/'));
    assert.ok(result.byteLength > 500);

    // Poll briefly for webhook summary to be attached
    let finalJob = completed;
    for (let i = 0; i < 20; i += 1) {
      const wh = finalJob.webhook as { status?: string } | undefined;
      if (wh?.status === 'delivered') break;
      await new Promise(r => setTimeout(r, 40));
      finalJob = (await client.getJob(jobId)).job;
    }
    const whSummary = finalJob.webhook as { status: string; statusCode: number; attempts: number };
    assert.equal(whSummary.status, 'delivered');
    assert.equal(whSummary.statusCode, 200);
    assert.equal(receivedCallbacks.length, 1);

    const cb = receivedCallbacks[0]!;
    assert.equal(cb.event, 'job.completed');
    assert.ok(cb.timestamp);
    const expectedSig = signWebhookPayload(webhookSecret, cb.timestamp, cb.rawBody);
    assert.equal(cb.signature, expectedSig);

    // 4. Redirecting webhook must be blocked (redirect: 'manual')
    const redirJobSubmit = await client.submitJob({
      type: 'generate-3d',
      payload: { species: 'tulip', lod: 2, format: 'manifest' },
      webhookUrl: `${webhookBase}/redirect`,
    });
    const redirJobId = String(redirJobSubmit.job.id);
    let redirJob = await client.waitForJob(redirJobId, { pollIntervalMs: 50, timeoutMs: 15_000 });
    for (let i = 0; i < 20; i += 1) {
      const wh = redirJob.webhook as { status?: string } | undefined;
      if (wh?.status === 'failed') break;
      await new Promise(r => setTimeout(r, 40));
      redirJob = (await client.getJob(redirJobId)).job;
    }
    const redirWh = redirJob.webhook as { status: string; error?: string };
    assert.equal(redirWh.status, 'failed');
    assert.match(redirWh.error ?? '', /Redirecionamento/);

    // 5. MCP v1.4.0: 18 tools, 8 resources, flora://engines, flora_list_engine_presets, flora_submit_async_job
    const mcpToolsRes = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    const mcpTools = (await mcpToolsRes.json()) as { result: { tools: Array<{ name: string }> } };
    assert.equal(mcpTools.result.tools.length, 18);
    assert.ok(mcpTools.result.tools.some(t => t.name === 'flora_generate_engine_pack'));
    assert.ok(mcpTools.result.tools.some(t => t.name === 'flora_submit_async_job'));
    assert.ok(mcpTools.result.tools.some(t => t.name === 'flora_get_job_status'));

    const mcpEnginesRes = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'resources/read',
        params: { uri: 'flora://engines' },
      }),
    });
    const mcpEngines = (await mcpEnginesRes.json()) as {
      result: { contents: Array<{ text: string }> };
    };
    assert.ok(mcpEngines.result.contents[0]?.text.includes('unreal5'));

    // 6. Generated TS & Python SDKs include v1.4.0 methods
    assert.ok(generateTypeScriptSdkSource(srv.baseUrl).includes('generateEnginePack'));
    assert.ok(generatePythonSdkSource(srv.baseUrl).includes('def save_engine_pack'));
  } finally {
    await srv.close();
    await new Promise<void>((resolve, reject) => webhookServer.close(err => (err ? reject(err) : resolve())));
  }

  // 7. FLORA_API_KEY auth enforcement on new v1.4.0 routes
  const authed = await startTestServer({ apiKey: 'v140-secret-key' });
  try {
    const unauthEngines = await fetch(`${authed.baseUrl}/api/v1/engines`);
    assert.equal(unauthEngines.status, 401);
    const unauthJobs = await fetch(`${authed.baseUrl}/api/v1/jobs`);
    assert.equal(unauthJobs.status, 401);

    const authedClient = new FloraGenClient({ baseUrl: authed.baseUrl, apiKey: 'v140-secret-key' });
    const engines = await authedClient.listEngines();
    assert.equal((engines.engines as unknown[]).length, 3);
  } finally {
    await authed.close();
  }
});
