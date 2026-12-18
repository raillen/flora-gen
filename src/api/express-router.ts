/**
 * Express Router exposing the Flora Gen 3D Generation REST API (/api/v1/*)
 * and Model Context Protocol Streamable HTTP endpoint (/mcp).
 */

import { timingSafeEqual } from 'node:crypto';
import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import { isRecord } from '../model/assets/contract';
import { EphemeralArtifactStore, isValidArtifactId } from './artifact-store';
import {
  FLORA_API_CATEGORIES,
  FLORA_EXPORT_FORMATS,
  getAllCatalogEntries,
  getCategoryOrSpeciesSchema,
  listCuratedPresets,
  queryFloraCatalog,
} from './flora-catalog';
import {
  generateFlora3dAsset,
  generateFlora3dBatchZip,
  parseGenerate3dRequest,
} from './flora-engine';
import {
  FLORA_25D_MODES,
  FLORA_25D_OUTPUT_FORMATS,
  generateFlora25dAsset,
  generateFlora25dBatchZip,
  list25dPresetsAndStyles,
} from './flora-25d-engine';
import {
  FLORA_BIOME_EXPORT_FORMATS,
  generateFloraBiome3d,
  listBiomesCatalog,
  resolveBiomeRecipeForShare,
} from './flora-biome-engine';
import { buildBiomeShareUrl, decodeBiomeShareToken } from '../model/assets/biome-share';
import {
  MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_TOOL_DEFINITIONS,
  handleMcpJsonRpcMessage,
} from './mcp-handler';
import { buildFloraOpenApiSpec } from './openapi';
import { generatePythonSdkSource, generateTypeScriptSdkSource } from './sdk-generator';
import {
  ENGINE_PRESET_IDS,
  generateFloraEnginePackZip,
  listEnginePresetsCatalog,
} from './flora-engine-pack';
import {
  ASYNC_JOB_TYPES,
  AsyncJobManager,
  isValidJobId,
} from './job-queue';
import type { AssetLod } from '../model/assets/contract';
import {
  MATERIAL_QUALITY_PRESETS,
  PRODUCTION_PROFILES,
  getSpeciesDefinition,
  listSpeciesDefinitions,
  parseSpeciesDefinition,
} from '../model/assets/species-definition';
import type { MaterialQualityPresetId, ProductionProfileId } from '../model/assets/species-definition';
import { summarizePlantGraph } from '../core/botany/plant-graph';
import { buildSpeciesMorphologyBuffers } from '../core/botany/species-builder';
import { serializeGlb } from '../export/asset-glb';
import { optimizeGlbBuffer } from '../export/gltf-pipeline';
import { listProductionProfiles } from '../export/production-profiles';
import { assembleMorphologyGroupFromBuffers } from '../generators/vegetation/morphology-bridge';
import { MATERIAL_QUALITY_SPECS } from '../rendering/vegetation/material-profiles';

export interface FloraApiRouterOptions {
  readonly artifactStore?: EphemeralArtifactStore;
  readonly jobManager?: AsyncJobManager;
  /** Optional server-side Bearer API key (defaults to process.env.FLORA_API_KEY). */
  readonly apiKey?: string;
  /** Optional comma-separated allowed CORS origins (defaults to process.env.FLORA_CORS_ORIGIN). */
  readonly allowedOrigins?: string;
  /** Max heavy generation requests per minute per client IP. */
  readonly rateLimitPerMinute?: number;
}

function safeTokenEquals(provided: string, expected: string): boolean {
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(providedBuf, expectedBuf);
}

function extractRequestOrigin(req: Request): string {
  const forwardedProto = req.header('x-forwarded-proto')?.split(',')[0]?.trim();
  const forwardedHost = req.header('x-forwarded-host')?.split(',')[0]?.trim();
  const proto = forwardedProto === 'https' || forwardedProto === 'http' ? forwardedProto : req.protocol;
  const host = forwardedHost || req.header('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

function sanitizeHeaderFilename(filename: string): string {
  return filename.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 100) || 'flora-gen-asset';
}

function createRateLimiter(limitPerMinute: number): (req: Request, res: Response, next: NextFunction) => void {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || 'local';
    const current = hits.get(key);
    if (!current || current.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + 60_000 });
      if (hits.size > 512) {
        for (const [entryKey, entry] of hits.entries()) {
          if (entry.resetAt <= now) hits.delete(entryKey);
        }
      }
      next();
      return;
    }

    if (current.count >= limitPerMinute) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Limite de taxa excedido. Aguarde alguns segundos antes de gerar mais modelos.',
        retryAfterSec,
      });
      return;
    }

    current.count += 1;
    next();
  };
}

export function createFloraApiRouter(options: FloraApiRouterOptions = {}): Router {
  const router = express.Router();
  const artifactStore = options.artifactStore ?? new EphemeralArtifactStore();
  const jobManager = options.jobManager ?? new AsyncJobManager({ artifactStore });
  const configuredApiKey = (options.apiKey ?? process.env.FLORA_API_KEY ?? '').trim();
  const configuredCorsRaw = (options.allowedOrigins ?? process.env.FLORA_CORS_ORIGIN ?? '').trim();
  const allowedOriginSet = new Set(
    configuredCorsRaw
      .split(',')
      .map(s => s.trim())
      .filter(Boolean),
  );
  const generationRateLimiter = createRateLimiter(Math.max(10, options.rateLimitPerMinute ?? 60));

  // Strict bounded JSON parsing for API and MCP routes only
  router.use(['/api/v1', '/mcp'], express.json({ limit: '512kb' }));

  // Scoped CORS middleware (never uses wildcard * when API-key auth is enabled)
  router.use(['/api/v1', '/mcp'], (req, res, next) => {
    const origin = req.header('origin');
    if (origin) {
      const requestOrigin = extractRequestOrigin(req);
      if (origin === requestOrigin || allowedOriginSet.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
      } else if (!configuredApiKey && allowedOriginSet.size === 0) {
        // Unauthenticated public dev mode allows cross-origin tool/agent testing
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
      }
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key, Mcp-Session-Id');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Content-Disposition, X-Flora-Artifact-Id, X-Flora-Triangles, X-Flora-25D-Mode, X-Flora-Sheet-Size, X-Flora-Frame-Count, X-Flora-Generation-Ms',
    );

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Optional server-side Bearer / X-API-Key authentication guard
  function requireApiKeyIfConfigured(req: Request, res: Response, next: NextFunction): void {
    if (!configuredApiKey) {
      next();
      return;
    }
    const authHeader = req.header('authorization') ?? '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const headerKey = (req.header('x-api-key') ?? '').trim();
    const provided = bearerToken || headerKey;

    if (!provided || !safeTokenEquals(provided, configuredApiKey)) {
      res.status(401).json({
        error: 'Autenticação obrigatória. Envie Authorization: Bearer <FLORA_API_KEY> ou X-API-Key.',
      });
      return;
    }
    next();
  }

  // 1. Health & capabilities (always public)
  router.get('/api/v1/health', (req, res) => {
    const origin = extractRequestOrigin(req);
    const catalog = getAllCatalogEntries();
    res.json({
      status: 'ok',
      service: 'flora-gen-3d-api',
      version: '1.8.0',
      authRequired: configuredApiKey.length > 0,
      speciesCount: catalog.length,
      categories: FLORA_API_CATEGORIES,
      formats: FLORA_EXPORT_FORMATS,
      modes25d: FLORA_25D_MODES,
      outputFormats25d: FLORA_25D_OUTPUT_FORMATS,
      biomeFormats: FLORA_BIOME_EXPORT_FORMATS,
      engines: ENGINE_PRESET_IDS,
      asyncJobTypes: ASYNC_JOB_TYPES,
      artifactCache: artifactStore.stats(),
      jobQueue: jobManager.stats(),
      endpoints: {
        openapi: `${origin}/api/v1/openapi.json`,
        catalog: `${origin}/api/v1/catalog`,
        presets: `${origin}/api/v1/presets`,
        presets25d: `${origin}/api/v1/25d/presets`,
        biomes: `${origin}/api/v1/biomes`,
        biomeShare: `${origin}/api/v1/biomes/share`,
        engines: `${origin}/api/v1/engines`,
        generate: `${origin}/api/v1/generate`,
        generate25d: `${origin}/api/v1/generate-25d`,
        generateBiome: `${origin}/api/v1/generate-biome`,
        generateEnginePack: `${origin}/api/v1/generate-engine-pack`,
        batch: `${origin}/api/v1/batch`,
        batch25d: `${origin}/api/v1/batch-25d`,
        jobs: `${origin}/api/v1/jobs`,
        sdkTypeScript: `${origin}/api/v1/sdk/typescript`,
        sdkPython: `${origin}/api/v1/sdk/python`,
        mcp: `${origin}/mcp`,
      },
    });
  });

  // 2. OpenAPI 3.1 Specification (always public for discovery)
  router.get('/api/v1/openapi.json', (req, res) => {
    const origin = extractRequestOrigin(req);
    res.json(buildFloraOpenApiSpec(origin));
  });

  // 3. Species Catalog
  router.get('/api/v1/catalog', requireApiKeyIfConfigured, (req, res) => {
    try {
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
      const limit = Number.isFinite(limitRaw) ? limitRaw : undefined;
      const result = queryFloraCatalog({ category, search, limit });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Parâmetros de catálogo inválidos.' });
    }
  });

  // 4. Curated Presets
  router.get('/api/v1/presets', requireApiKeyIfConfigured, (_req, res) => {
    res.json({ presets: listCuratedPresets() });
  });

  // 5. Category / Species Schema Introspection
  router.get('/api/v1/schema/:target', requireApiKeyIfConfigured, (req, res) => {
    try {
      const target = String(req.params.target ?? '').trim();
      const schema = getCategoryOrSpeciesSchema(target);
      res.json(schema);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Espécie ou categoria não encontrada.' });
    }
  });

  // 6. Dry-run Recipe & Request Validator
  router.post('/api/v1/validate', requireApiKeyIfConfigured, (req, res) => {
    try {
      const validated = parseGenerate3dRequest(req.body);
      res.json({
        valid: true,
        category: validated.category,
        species: validated.species,
        seed: validated.seed,
        style: validated.style,
        lod: validated.lod,
        format: validated.format,
        filenameBase: validated.filenameBase,
        recipe: validated.recipe,
      });
    } catch (err) {
      res.status(400).json({
        valid: false,
        error: err instanceof Error ? err.message : 'Receita inválida.',
      });
    }
  });

  // 7. Single 3D Asset Generation (binary download or JSON metadata + ephemeral download URL)
  router.post('/api/v1/generate', requireApiKeyIfConfigured, generationRateLimiter, async (req, res) => {
    try {
      const body = isRecord(req.body) ? req.body : {};
      const responseMode =
        req.query.mode === 'json' || body.responseMode === 'json'
          ? 'json'
          : 'binary';
      const includeBase64 = body.includeBase64 === true;

      const generated = await generateFlora3dAsset(body);
      const artifact = artifactStore.put({
        filename: generated.filename,
        mimeType: generated.mimeType,
        bytes: generated.bytes,
        metadata: {
          category: generated.category,
          species: generated.species,
          seed: generated.seed,
          lod: generated.lod,
          format: generated.format,
        },
      });

      res.setHeader('X-Flora-Artifact-Id', artifact.id);
      res.setHeader('X-Flora-Triangles', String(generated.manifest.geometry.triangles));
      res.setHeader('X-Flora-Generation-Ms', String(generated.generationTimeMs));

      if (responseMode === 'json') {
        const origin = extractRequestOrigin(req);
        const downloadPath = `/api/v1/artifacts/${artifact.id}`;
        const responsePayload: Record<string, unknown> = {
          artifactId: artifact.id,
          filename: generated.filename,
          mimeType: generated.mimeType,
          byteLength: generated.byteLength,
          generationTimeMs: generated.generationTimeMs,
          category: generated.category,
          species: generated.species,
          seed: generated.seed,
          style: generated.style,
          lod: generated.lod,
          format: generated.format,
          downloadPath,
          downloadUrl: `${origin}${downloadPath}`,
          manifest: generated.manifest,
          recipe: generated.recipe,
        };
        if (includeBase64 && generated.byteLength <= 4 * 1024 * 1024) {
          responsePayload.base64 = Buffer.from(generated.bytes).toString('base64');
        }
        res.json(responsePayload);
        return;
      }

      res.setHeader('Content-Type', generated.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${sanitizeHeaderFilename(generated.filename)}"`,
      );
      res.status(200).send(Buffer.from(generated.bytes));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Falha ao gerar modelo 3D.',
      });
    }
  });

  // 8. Batch Multi-Asset ZIP Generation (1..8 models)
  router.post('/api/v1/batch', requireApiKeyIfConfigured, generationRateLimiter, async (req, res) => {
    try {
      const body = isRecord(req.body) ? req.body : {};
      const responseMode =
        req.query.mode === 'json' || body.responseMode === 'json'
          ? 'json'
          : 'binary';

      const batch = await generateFlora3dBatchZip(body);
      const artifact = artifactStore.put({
        filename: batch.filename,
        mimeType: batch.mimeType,
        bytes: batch.bytes,
        metadata: { itemCount: batch.items.length },
      });

      res.setHeader('X-Flora-Artifact-Id', artifact.id);
      res.setHeader('X-Flora-Generation-Ms', String(batch.generationTimeMs));

      if (responseMode === 'json') {
        const origin = extractRequestOrigin(req);
        const downloadPath = `/api/v1/artifacts/${artifact.id}`;
        res.json({
          artifactId: artifact.id,
          filename: batch.filename,
          mimeType: batch.mimeType,
          byteLength: batch.byteLength,
          generationTimeMs: batch.generationTimeMs,
          downloadPath,
          downloadUrl: `${origin}${downloadPath}`,
          items: batch.items,
        });
        return;
      }

      res.setHeader('Content-Type', batch.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${sanitizeHeaderFilename(batch.filename)}"`,
      );
      res.status(200).send(Buffer.from(batch.bytes));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Falha ao gerar pacote em lote.',
      });
    }
  });

  // 8b. 2.5D Presets & Game Projection Styles Discovery
  router.get('/api/v1/25d/presets', requireApiKeyIfConfigured, (_req, res) => {
    res.json(list25dPresetsAndStyles());
  });

  // 8c. Headless 2.5D Generation (Game Sprites, Sprite Stacking 2.5D, Impostor Atlas)
  router.post('/api/v1/generate-25d', requireApiKeyIfConfigured, generationRateLimiter, async (req, res) => {
    try {
      const body = isRecord(req.body) ? req.body : {};
      const responseMode =
        req.query.mode === 'json' || body.responseMode === 'json'
          ? 'json'
          : 'binary';
      const includeBase64 = body.includeBase64 === true;

      const generated = await generateFlora25dAsset(body);
      const artifact = artifactStore.put({
        filename: generated.filename,
        mimeType: generated.mimeType,
        bytes: generated.bytes,
        metadata: {
          mode: generated.mode,
          category: generated.category,
          species: generated.species,
          seed: generated.seed,
          outputFormat: generated.outputFormat,
          sheetWidth: generated.sheetWidth,
          sheetHeight: generated.sheetHeight,
        },
      });

      res.setHeader('X-Flora-Artifact-Id', artifact.id);
      res.setHeader('X-Flora-25D-Mode', generated.mode);
      res.setHeader('X-Flora-Sheet-Size', `${generated.sheetWidth}x${generated.sheetHeight}`);
      res.setHeader('X-Flora-Frame-Count', String(generated.frameCount));
      res.setHeader('X-Flora-Generation-Ms', String(generated.generationTimeMs));

      if (responseMode === 'json') {
        const origin = extractRequestOrigin(req);
        const downloadPath = `/api/v1/artifacts/${artifact.id}`;
        const responsePayload: Record<string, unknown> = {
          artifactId: artifact.id,
          mode: generated.mode,
          filename: generated.filename,
          mimeType: generated.mimeType,
          byteLength: generated.byteLength,
          sheetWidth: generated.sheetWidth,
          sheetHeight: generated.sheetHeight,
          frameCount: generated.frameCount,
          generationTimeMs: generated.generationTimeMs,
          category: generated.category,
          species: generated.species,
          seed: generated.seed,
          outputFormat: generated.outputFormat,
          downloadPath,
          downloadUrl: `${origin}${downloadPath}`,
          manifest: generated.manifest,
        };
        if (includeBase64 && generated.byteLength <= 4 * 1024 * 1024) {
          responsePayload.base64 = Buffer.from(generated.bytes).toString('base64');
        }
        res.json(responsePayload);
        return;
      }

      res.setHeader('Content-Type', generated.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${sanitizeHeaderFilename(generated.filename)}"`,
      );
      res.status(200).send(Buffer.from(generated.bytes));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Falha ao gerar asset 2.5D.',
      });
    }
  });

  // 8d. Batch Multi-Species 2.5D Generation (up to 6 spritesheets/stacks/impostors in 1 ZIP)
  router.post('/api/v1/batch-25d', requireApiKeyIfConfigured, generationRateLimiter, async (req, res) => {
    try {
      const body = isRecord(req.body) ? req.body : {};
      const responseMode =
        req.query.mode === 'json' || body.responseMode === 'json'
          ? 'json'
          : 'binary';

      const batch = await generateFlora25dBatchZip(body);
      const artifact = artifactStore.put({
        filename: batch.filename,
        mimeType: batch.mimeType,
        bytes: batch.bytes,
        metadata: {
          itemCount: batch.items.length,
          totalPixels: batch.totalPixels,
        },
      });

      res.setHeader('X-Flora-Artifact-Id', artifact.id);
      res.setHeader('X-Flora-Batch-Count', String(batch.items.length));
      res.setHeader('X-Flora-Generation-Ms', String(batch.generationTimeMs));

      if (responseMode === 'json') {
        const origin = extractRequestOrigin(req);
        const downloadPath = `/api/v1/artifacts/${artifact.id}`;
        res.json({
          artifactId: artifact.id,
          filename: batch.filename,
          mimeType: batch.mimeType,
          byteLength: batch.byteLength,
          totalPixels: batch.totalPixels,
          generationTimeMs: batch.generationTimeMs,
          downloadPath,
          downloadUrl: `${origin}${downloadPath}`,
          items: batch.items,
        });
        return;
      }

      res.setHeader('Content-Type', batch.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${sanitizeHeaderFilename(batch.filename)}"`,
      );
      res.status(200).send(Buffer.from(batch.bytes));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Falha ao gerar lote 2.5D.',
      });
    }
  });

  // 8e. Biome ("Montar Mapa") Presets Discovery
  router.get('/api/v1/biomes', requireApiKeyIfConfigured, (_req, res) => {
    res.json(listBiomesCatalog());
  });

  // 8f. Headless 3D Biome ("Montar Mapa") Generation
  router.post('/api/v1/generate-biome', requireApiKeyIfConfigured, generationRateLimiter, async (req, res) => {
    try {
      const body = isRecord(req.body) ? req.body : {};
      const responseMode =
        req.query.mode === 'json' || body.responseMode === 'json'
          ? 'json'
          : 'binary';
      const includeBase64 = body.includeBase64 === true;

      const generated = await generateFloraBiome3d(body);
      const artifact = artifactStore.put({
        filename: generated.filename,
        mimeType: generated.mimeType,
        bytes: generated.bytes,
        metadata: {
          preset: generated.preset,
          seed: generated.seed,
          style: generated.style,
          lod: generated.lod,
          format: generated.format,
          plantCount: generated.plantCount,
        },
      });

      res.setHeader('X-Flora-Artifact-Id', artifact.id);
      res.setHeader('X-Flora-Biome-Preset', generated.preset);
      res.setHeader('X-Flora-Biome-Plants', String(generated.plantCount));
      res.setHeader('X-Flora-Triangles', String(generated.triangles));
      res.setHeader('X-Flora-Generation-Ms', String(generated.generationTimeMs));

      if (responseMode === 'json') {
        const origin = extractRequestOrigin(req);
        const downloadPath = `/api/v1/artifacts/${artifact.id}`;
        const responsePayload: Record<string, unknown> = {
          artifactId: artifact.id,
          preset: generated.preset,
          seed: generated.seed,
          style: generated.style,
          lod: generated.lod,
          format: generated.format,
          filename: generated.filename,
          mimeType: generated.mimeType,
          byteLength: generated.byteLength,
          plantCount: generated.plantCount,
          triangles: generated.triangles,
          meshes: generated.meshes,
          colliderCount: generated.colliderCount,
          generationTimeMs: generated.generationTimeMs,
          downloadPath,
          downloadUrl: `${origin}${downloadPath}`,
          manifest: generated.manifest,
        };
        if (includeBase64 && generated.byteLength <= 4 * 1024 * 1024) {
          responsePayload.base64 = Buffer.from(generated.bytes).toString('base64');
        }
        res.json(responsePayload);
        return;
      }

      res.setHeader('Content-Type', generated.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${sanitizeHeaderFilename(generated.filename)}"`,
      );
      res.status(200).send(Buffer.from(generated.bytes));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Falha ao gerar bioma 3D.',
      });
    }
  });

  // 8g. Compact Shareable Biome Link Encoding & Decoding
  router.post('/api/v1/biomes/share', requireApiKeyIfConfigured, (req, res) => {
    try {
      const origin = extractRequestOrigin(req);
      const recipe = resolveBiomeRecipeForShare(isRecord(req.body) ? req.body : {});
      const shared = buildBiomeShareUrl(recipe, origin);
      res.json({
        token: shared.token,
        relativeUrl: shared.relativeUrl,
        shareUrl: shared.url,
        compactPresetMode: shared.compactPresetMode,
        preset: recipe.preset,
        seed: recipe.seed,
        plantCount: recipe.placements.length,
        tokenLength: shared.token.length,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Falha ao gerar link compartilhável de bioma.',
      });
    }
  });

  router.get('/api/v1/biomes/share/:token', requireApiKeyIfConfigured, (req, res) => {
    try {
      const token = String(req.params.token ?? '');
      const recipe = decodeBiomeShareToken(token);
      res.json({
        token,
        recipe,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Token de bioma compartilhado inválido.',
      });
    }
  });

  // 8h. Zero-Dependency Typed Client SDK Downloads (TypeScript & Python)
  router.get('/api/v1/sdk/typescript', requireApiKeyIfConfigured, (req, res) => {
    const origin = extractRequestOrigin(req);
    const source = generateTypeScriptSdkSource(origin);
    res.setHeader('Content-Type', 'text/typescript; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="flora-gen-client.ts"');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(source);
  });

  router.get('/api/v1/sdk/python', requireApiKeyIfConfigured, (req, res) => {
    const origin = extractRequestOrigin(req);
    const source = generatePythonSdkSource(origin);
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="flora_gen_client.py"');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(source);
  });

  // 8i. Game Engine Export Presets Catalog (Godot 4, Unity, Unreal Engine 5)
  router.get('/api/v1/engines', requireApiKeyIfConfigured, (_req, res) => {
    res.json(listEnginePresetsCatalog());
  });

  // 8j. Headless Engine-Ready Package Export (.zip with GLBs + .tscn / .meta+C# / UE5 Python)
  router.post('/api/v1/generate-engine-pack', requireApiKeyIfConfigured, generationRateLimiter, async (req, res) => {
    try {
      const body = isRecord(req.body) ? req.body : {};
      const responseMode =
        req.query.mode === 'json' || body.responseMode === 'json'
          ? 'json'
          : 'binary';
      const includeBase64 = body.includeBase64 === true;

      const generated = await generateFloraEnginePackZip(body);
      const artifact = artifactStore.put({
        filename: generated.filename,
        mimeType: generated.mimeType,
        bytes: generated.bytes,
        metadata: {
          engine: generated.engine,
          category: generated.category,
          species: generated.species,
          seed: generated.seed,
          lods: generated.lods,
          entryCount: generated.entryNames.length,
        },
      });

      res.setHeader('X-Flora-Artifact-Id', artifact.id);
      res.setHeader('X-Flora-Engine', generated.engine);
      res.setHeader('X-Flora-Triangles', String(generated.trianglesLod0));
      res.setHeader('X-Flora-Generation-Ms', String(generated.generationTimeMs));

      if (responseMode === 'json') {
        const origin = extractRequestOrigin(req);
        const downloadPath = `/api/v1/artifacts/${artifact.id}`;
        const responsePayload: Record<string, unknown> = {
          artifactId: artifact.id,
          engine: generated.engine,
          engineLabel: generated.engineLabel,
          category: generated.category,
          species: generated.species,
          seed: generated.seed,
          style: generated.style,
          includeMultiLod: generated.includeMultiLod,
          lods: generated.lods,
          trianglesLod0: generated.trianglesLod0,
          colliderCount: generated.colliderCount,
          filename: generated.filename,
          mimeType: generated.mimeType,
          byteLength: generated.byteLength,
          generationTimeMs: generated.generationTimeMs,
          entryNames: generated.entryNames,
          downloadPath,
          downloadUrl: `${origin}${downloadPath}`,
          manifest: generated.manifest,
        };
        if (includeBase64 && generated.byteLength <= 4 * 1024 * 1024) {
          responsePayload.base64 = Buffer.from(generated.bytes).toString('base64');
        }
        res.json(responsePayload);
        return;
      }

      res.setHeader('Content-Type', generated.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${sanitizeHeaderFilename(generated.filename)}"`,
      );
      res.status(200).send(Buffer.from(generated.bytes));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Falha ao gerar pacote para engine.',
      });
    }
  });

  // 8k. Asynchronous Generation Jobs & Signed Webhook Callbacks
  router.post('/api/v1/jobs', requireApiKeyIfConfigured, generationRateLimiter, async (req, res) => {
    try {
      const body = isRecord(req.body) ? req.body : {};
      const origin = extractRequestOrigin(req);
      const job = await jobManager.submit({
        type: body.type,
        payload: body.payload,
        webhookUrl: body.webhookUrl,
        publicBaseUrl: origin,
      });
      res.status(202).json({
        job,
        statusUrl: `${origin}/api/v1/jobs/${job.id}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao enfileirar job assíncrono.';
      const status = msg.includes('Fila de jobs cheia') ? 429 : 400;
      res.status(status).json({ error: msg });
    }
  });

  router.get('/api/v1/jobs', requireApiKeyIfConfigured, (req, res) => {
    const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 20;
    const limit = Number.isFinite(limitRaw) ? limitRaw : 20;
    res.json({
      jobs: jobManager.list(limit),
      stats: jobManager.stats(),
    });
  });

  router.get('/api/v1/jobs/:id', requireApiKeyIfConfigured, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidJobId(id)) {
      res.status(400).json({ error: 'ID de job inválido.' });
      return;
    }
    const job = jobManager.get(id);
    if (!job) {
      res.status(404).json({ error: 'Job não encontrado ou expirado.' });
      return;
    }
    res.json({ job });
  });

  // 9. Ephemeral Binary Artifact Download
  router.get('/api/v1/artifacts/:id', requireApiKeyIfConfigured, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidArtifactId(id)) {
      res.status(400).json({ error: 'ID de artefato inválido.' });
      return;
    }
    const artifact = artifactStore.get(id);
    if (!artifact) {
      res.status(404).json({ error: 'Artefato não encontrado ou expirado.' });
      return;
    }

    res.setHeader('Content-Type', artifact.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${sanitizeHeaderFilename(artifact.filename)}"`,
    );
    res.setHeader('Cache-Control', 'private, max-age=600');
    res.status(200).send(Buffer.from(artifact.bytes));
  });

  // 9b. Botanical Morphology Core Catalog & Generation (v2.0 additive)
  router.get('/api/v1/morphology/species', (_req, res) => {
    res.json({
      count: listSpeciesDefinitions().length,
      species: listSpeciesDefinitions(),
      productionProfiles: listProductionProfiles(),
      materialQualityPresets: Object.values(MATERIAL_QUALITY_SPECS),
    });
  });

  router.post('/api/v1/morphology/generate', requireApiKeyIfConfigured, generationRateLimiter, async (req, res) => {
    if (!isRecord(req.body)) {
      res.status(400).json({ error: 'Corpo JSON inválido.' });
      return;
    }

    try {
      const speciesDef = isRecord(req.body.speciesDefinition)
        ? parseSpeciesDefinition(req.body.speciesDefinition)
        : getSpeciesDefinition(typeof req.body.speciesId === 'string' ? req.body.speciesId : 'oak-colonized');

      if (!speciesDef) {
        res.status(404).json({
          error: `Espécie declarativa não encontrada: "${String(req.body.speciesId ?? '')}".`,
        });
        return;
      }

      const rawProfile = typeof req.body.profile === 'string' ? req.body.profile : 'game';
      const profile = (PRODUCTION_PROFILES.includes(rawProfile as ProductionProfileId)
        ? rawProfile
        : 'game') as ProductionProfileId;
      const rawMatQuality = typeof req.body.materialQuality === 'string' ? req.body.materialQuality : 'balanced';
      const materialQuality = (MATERIAL_QUALITY_PRESETS.includes(rawMatQuality as MaterialQualityPresetId)
        ? rawMatQuality
        : 'balanced') as MaterialQualityPresetId;
      const rawLod = typeof req.body.lod === 'number' ? req.body.lod : 0;
      const lod = Math.max(0, Math.min(2, Math.round(rawLod))) as AssetLod;
      const seed = typeof req.body.seed === 'string' && req.body.seed.trim() ? req.body.seed.trim().slice(0, 80) : 'flora-api-01';
      const format = req.body.format === 'json' ? 'json' : 'glb';
      const quantizeOpt = req.body.quantize === true;
      const meshoptOpt = req.body.meshopt === true;

      const buffers = buildSpeciesMorphologyBuffers(speciesDef, { seed, profile, lod });

      if (format === 'json') {
        res.json({
          speciesId: speciesDef.id,
          seed,
          profile,
          materialQuality,
          lod,
          metrics: buffers.metrics,
          plantGraphSummary: summarizePlantGraph(buffers.graph),
        });
        return;
      }

      const built = assembleMorphologyGroupFromBuffers(speciesDef, buffers);
      try {
        const rawGlb = await serializeGlb(built.group);
        const optimized = await optimizeGlbBuffer(rawGlb, {
          profile,
          quantize: quantizeOpt,
          meshopt: meshoptOpt,
        });
        const filename = sanitizeHeaderFilename(`flora-morph-${speciesDef.id}-${profile}-lod${lod}.glb`);
        res.setHeader('Content-Type', 'model/gltf-binary');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('X-Flora-Triangles', String(built.triangles));
        res.setHeader('X-Flora-Generation-Ms', buffers.metrics.generationMs.toFixed(1));
        res.setHeader('X-Flora-Optimization-Ops', optimized.operationsApplied.join(','));
        res.setHeader('X-Flora-Savings-Percent', optimized.savingsPercent.toFixed(2));
        res.status(200).send(Buffer.from(optimized.buffer));
      } finally {
        built.dispose();
      }
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Erro ao gerar morfologia botânica.',
      });
    }
  });

  // 10. MCP Streamable HTTP Discovery (GET /mcp)
  router.get('/mcp', (req, res) => {
    const origin = extractRequestOrigin(req);
    res.json({
      protocol: 'model-context-protocol',
      protocolVersion: MCP_PROTOCOL_VERSION,
      transport: 'streamable-http',
      endpoint: `${origin}/mcp`,
      serverInfo: MCP_SERVER_INFO,
      authRequired: configuredApiKey.length > 0,
      tools: MCP_TOOL_DEFINITIONS.map(t => ({ name: t.name, description: t.description })),
      resources: MCP_RESOURCES,
    });
  });

  // 11. MCP Streamable HTTP JSON-RPC 2.0 Endpoint (POST /mcp)
  router.post('/mcp', requireApiKeyIfConfigured, generationRateLimiter, async (req, res) => {
    const origin = extractRequestOrigin(req);
    const ctx = {
      artifactStore,
      jobManager,
      publicBaseUrl: origin,
    };

    try {
      if (Array.isArray(req.body)) {
        if (req.body.length === 0 || req.body.length > 10) {
          res.status(400).json({
            jsonrpc: '2.0',
            id: null,
            error: { code: -32600, message: 'JSON-RPC batch deve conter entre 1 e 10 mensagens.' },
          });
          return;
        }
        const responses = [];
        for (const msg of req.body) {
          const reply = await handleMcpJsonRpcMessage(msg, ctx);
          if (reply !== null) responses.push(reply);
        }
        if (responses.length === 0) {
          res.status(202).end();
          return;
        }
        res.status(200).json(responses);
        return;
      }

      const reply = await handleMcpJsonRpcMessage(req.body, ctx);
      if (reply === null) {
        res.status(202).end();
        return;
      }
      res.status(200).json(reply);
    } catch (err) {
      res.status(500).json({
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32603,
          message: err instanceof Error ? err.message : 'Internal MCP error',
        },
      });
    }
  });

  // Safe JSON parse error handler
  router.use(['/api/v1', '/mcp'], (err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
      res.status(400).json({ error: 'JSON malformado no corpo da requisição.' });
      return;
    }
    next(err);
  });

  return router;
}
