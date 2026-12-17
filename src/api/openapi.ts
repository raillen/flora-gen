/**
 * OpenAPI 3.1 specification builder for the Flora Gen 3D Generation API.
 */

import { FLORA_API_CATEGORIES, FLORA_EXPORT_FORMATS } from './flora-catalog';
import { MAX_BATCH_ITEMS } from './flora-engine';
import { FLORA_25D_MODES, FLORA_25D_OUTPUT_FORMATS, MAX_25D_BATCH_ITEMS } from './flora-25d-engine';
import { FLORA_BIOME_EXPORT_FORMATS, MAX_HEADLESS_BIOME_PLACEMENTS } from './flora-biome-engine';
import { biomePresets, groundThemes, mapStyles } from '../model/assets/biome-composer';
import { gameSpriteStyleIds } from '../model/assets/game-sprites';
import { environmentalConditions } from '../model/assets/tree';
import { vineSupportModes } from '../model/assets/nature-prop-types';
import { ENGINE_PRESET_IDS } from '../export/engine-presets';
import { ASYNC_JOB_TYPES } from './job-queue';

export function buildFloraOpenApiSpec(serverOrigin = 'http://localhost:3000'): Record<string, unknown> {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Flora Gen 3D, 2.5D, Biomes & Engine Packs API & MCP',
      version: '1.8.0',
      description:
        'Headless procedural 3D, 2.5D, Climbing Vines (wall/arch/hanging/ground), Survival Fungi & Berries, Legumes, Cereal/Fiber Crops, PANCs, Medicinal/Alchemical Herbs, Global Ornamentals, Detached Harvested Produce, Global & Survival Trees (67 species), multi-species Biomes, and Game Engine Packages (Godot 4, Unity, Unreal Engine 5) across 312 species & 11 categories.',
    },
    servers: [
      {
        url: serverOrigin,
        description: 'Flora Gen Studio & Headless 3D API Server',
      },
    ],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Required only when FLORA_API_KEY is configured on the server.',
        },
      },
      schemas: {
        Generate3dRequest: {
          type: 'object',
          properties: {
            category: {
              type: 'string',
              enum: [...FLORA_API_CATEGORIES],
              description: 'Optional botanical category (auto-detected from species if omitted).',
            },
            species: {
              type: 'string',
              example: 'oak',
              description: 'Species or variant ID from /api/v1/catalog (e.g. oak, ipe-yellow, azalea, sunflower, victoria).',
            },
            presetId: {
              type: 'string',
              example: 'ipe-golden-cerrado',
              description: 'Optional curated showcase preset ID from /api/v1/presets.',
            },
            seed: {
              type: 'string',
              example: 'AGENT-OAK-001',
              description: 'Deterministic seed string (1–64 chars).',
            },
            style: {
              type: 'string',
              enum: ['faceted', 'stylized', 'cartoon', 'realistic'],
              description: 'Visual style: faceted/stylized (PBR Studio) or cartoon (Cartoon Cozy).',
            },
            lod: {
              type: 'integer',
              enum: [0, 1, 2],
              default: 0,
              description: '0 = Hero detail, 1 = Balanced game mesh, 2 = Lightweight distant mesh.',
            },
            format: {
              type: 'string',
              enum: [...FLORA_EXPORT_FORMATS],
              default: 'glb',
              description: 'Binary output format.',
            },
            filename: {
              type: 'string',
              example: 'oak-hero',
              description: 'Optional sanitized filename stem (without extension).',
            },
            subType: {
              type: 'string',
              example: 'hass',
              description: 'Optional cultivar/variety ID for supported botanical species or detached produce.',
            },
            presentation: {
              type: 'string',
              enum: ['whole', 'halved', 'cluster'],
              description: 'Detached produce presentation mode (category="produce"): whole, halved (3D cross-section), or cluster.',
            },
            ripeness: {
              type: 'string',
              enum: ['unripe', 'ripe', 'overripe', 'rotten'],
              description: 'Detached produce ripeness / survival spoilage state (category="produce").',
            },
            supportMode: {
              type: 'string',
              enum: [...vineSupportModes],
              description: 'Climbing vine support structure (category="vines"): wall, arch, hanging, or ground.',
            },
            parameters: {
              type: 'object',
              additionalProperties: true,
              description: 'Optional species-specific parameter overrides (see /api/v1/schema/{species}).',
            },
            recipe: {
              type: 'object',
              additionalProperties: true,
              description: 'Optional full canonical Flora Gen recipe JSON exported from the studio.',
            },
            responseMode: {
              type: 'string',
              enum: ['binary', 'json'],
              default: 'binary',
              description:
                'Use "binary" (default) to receive the raw .glb/.obj/.zip file directly, or "json" to receive metadata + a temporary /api/v1/artifacts/{id} download URL.',
            },
            includeBase64: {
              type: 'boolean',
              default: false,
              description: 'When responseMode="json", optionally include base64-encoded binary data.',
            },
          },
        },
        BatchGenerateRequest: {
          type: 'object',
          required: ['items'],
          properties: {
            filename: {
              type: 'string',
              default: 'flora-gen-batch-pack',
            },
            responseMode: {
              type: 'string',
              enum: ['binary', 'json'],
              default: 'binary',
            },
            items: {
              type: 'array',
              minItems: 1,
              maxItems: MAX_BATCH_ITEMS,
              items: { $ref: '#/components/schemas/Generate3dRequest' },
            },
          },
        },
        Generate25dRequest: {
          type: 'object',
          properties: {
            mode: {
              type: 'string',
              enum: [...FLORA_25D_MODES],
              default: 'game-sprites',
              description: '2.5D baking pipeline: game-sprites, sprite-stack, or impostor.',
            },
            species: { type: 'string', example: 'oak' },
            category: { type: 'string', enum: [...FLORA_API_CATEGORIES] },
            presetId: { type: 'string', description: 'Optional curated tree showcase preset ID.' },
            seed: { type: 'string', example: 'AGENT-25D-001' },
            style: { type: 'string', enum: ['faceted', 'stylized', 'cartoon', 'realistic'] },
            lod: { type: 'integer', enum: [0, 1, 2], default: 1 },
            subType: { type: 'string', description: 'Optional cultivar/variety ID.' },
            presentation: { type: 'string', enum: ['whole', 'halved', 'cluster'], description: 'Detached produce presentation (produce category).' },
            ripeness: { type: 'string', enum: ['unripe', 'ripe', 'overripe', 'rotten'], description: 'Detached produce ripeness/spoilage state (produce category).' },
            supportMode: { type: 'string', enum: [...vineSupportModes], description: 'Climbing vine support mode (vines category).' },
            outputFormat: {
              type: 'string',
              enum: [...FLORA_25D_OUTPUT_FORMATS],
              default: 'zip',
              description: 'zip (full pack with PNGs + manifest + viewer/README), png (spritesheet PNG), or manifest.',
            },
            responseMode: { type: 'string', enum: ['binary', 'json'], default: 'binary' },
            styleId: {
              type: 'string',
              enum: [...gameSpriteStyleIds],
              description: 'Camera style for mode="game-sprites".',
            },
            directions: { type: 'integer', enum: [1, 2, 4, 8, 16], default: 4 },
            animFrames: { type: 'integer', enum: [1, 4, 6, 8, 12], default: 6 },
            frameResolution: { type: 'integer', minimum: 32, maximum: 256, default: 128 },
            pixelArtMode: { type: 'boolean', default: true },
            outlinePixels: { type: 'integer', minimum: 0, maximum: 2, default: 1 },
            includeNormalMap: { type: 'boolean', default: true },
            preset: { type: 'string', description: 'Preset ID for sprite-stack or impostor modes.' },
            sliceCount: { type: 'integer', minimum: 8, maximum: 64, default: 32 },
            sliceResolution: { type: 'integer', minimum: 24, maximum: 128, default: 64 },
            sheetLayout: { type: 'string', enum: ['horizontal-strip', 'vertical-strip', 'compact-grid'] },
            projectionMode: { type: 'string', enum: ['octahedral-hemi', 'octahedral-full', 'turntable-25d'] },
            gridCols: { type: 'integer', minimum: 1, maximum: 8 },
            gridRows: { type: 'integer', minimum: 1, maximum: 8 },
          },
        },
        Batch25dRequest: {
          type: 'object',
          required: ['items'],
          properties: {
            filename: { type: 'string', default: 'flora-gen-25d-batch' },
            responseMode: { type: 'string', enum: ['binary', 'json'], default: 'binary' },
            defaults: {
              type: 'object',
              additionalProperties: true,
              description: 'Shared 2.5D options (mode, styleId, preset, frameResolution, directions, animFrames, etc.).',
            },
            items: {
              type: 'array',
              minItems: 1,
              maxItems: MAX_25D_BATCH_ITEMS,
              items: { $ref: '#/components/schemas/Generate25dRequest' },
            },
          },
        },
        GenerateBiomeRequest: {
          type: 'object',
          properties: {
            preset: { type: 'string', enum: [...biomePresets], default: 'mixed-forest' },
            seed: { type: 'string', example: 'BIOME-FOREST-01' },
            style: { type: 'string', enum: [...mapStyles], default: 'stylized' },
            lod: { type: 'integer', enum: [0, 1, 2], default: 2 },
            density: { type: 'number', minimum: 0.25, maximum: 1, default: 0.65 },
            plotRadius: { type: 'number', minimum: 3, maximum: 14 },
            showGround: { type: 'boolean', default: true },
            groundTheme: { type: 'string', enum: [...groundThemes] },
            environmentCondition: { type: 'string', enum: [...environmentalConditions], default: 'none' },
            forestAgeYears: { type: 'integer', minimum: 0, maximum: 120, default: 0 },
            format: { type: 'string', enum: [...FLORA_BIOME_EXPORT_FORMATS], default: 'glb' },
            filename: { type: 'string' },
            responseMode: { type: 'string', enum: ['binary', 'json'], default: 'binary' },
            includeBase64: { type: 'boolean', default: false },
            recipe: {
              type: 'object',
              additionalProperties: true,
              description: `Optional full MapCompositionRecipe JSON (max ${MAX_HEADLESS_BIOME_PLACEMENTS} placements).`,
            },
          },
        },
        GenerateEnginePackRequest: {
          type: 'object',
          properties: {
            engine: {
              type: 'string',
              enum: [...ENGINE_PRESET_IDS],
              default: 'godot4',
              description: 'Target game engine preset (godot4, unity, or unreal5).',
            },
            species: { type: 'string', example: 'oak' },
            category: { type: 'string', enum: [...FLORA_API_CATEGORIES] },
            presetId: { type: 'string', description: 'Optional curated showcase tree preset ID.' },
            seed: { type: 'string', example: 'ENGINE-OAK-01' },
            style: { type: 'string', enum: ['faceted', 'stylized', 'cartoon', 'realistic'] },
            lod: { type: 'integer', enum: [0, 1, 2], default: 0 },
            subType: { type: 'string', description: 'Optional cultivar/variety ID.' },
            supportMode: { type: 'string', enum: [...vineSupportModes], description: 'Climbing vine support mode (vines category).' },
            includeMultiLod: {
              type: 'boolean',
              description: 'Include LOD 0/1/2 GLBs inside the engine package (defaults to true for trees).',
            },
            filename: { type: 'string' },
            responseMode: { type: 'string', enum: ['binary', 'json'], default: 'binary' },
            includeBase64: { type: 'boolean', default: false },
          },
        },
        SubmitAsyncJobRequest: {
          type: 'object',
          required: ['type', 'payload'],
          properties: {
            type: {
              type: 'string',
              enum: [...ASYNC_JOB_TYPES],
              description: 'Generation pipeline to execute asynchronously.',
            },
            payload: {
              type: 'object',
              additionalProperties: true,
              description: 'Request payload matching the target pipeline schema.',
            },
            webhookUrl: {
              type: 'string',
              format: 'uri',
              description: 'Optional public HTTPS callback URL signed with X-Flora-Signature-256 (when FLORA_WEBHOOK_SECRET is configured).',
            },
          },
        },
      },
    },
    paths: {
      '/api/v1/health': {
        get: {
          summary: 'Health check and runtime capabilities',
          responses: { '200': { description: 'Server status, species count, and available endpoints.' } },
        },
      },
      '/api/v1/catalog': {
        get: {
          summary: 'List and search all 312 botanical 3D species & detached produce across 11 categories',
          parameters: [
            { name: 'category', in: 'query', schema: { type: 'string', enum: ['all', ...FLORA_API_CATEGORIES] } },
            { name: 'search', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 600, default: 500 } },
          ],
          responses: { '200': { description: 'Filtered species catalog with category counts.' } },
        },
      },
      '/api/v1/presets': {
        get: {
          summary: 'List curated showcase tree recipes ready for 1-call generation',
          responses: { '200': { description: 'Array of curated presets.' } },
        },
      },
      '/api/v1/schema/{target}': {
        get: {
          summary: 'Get valid parameters, ranges, and example JSON for a category or species',
          parameters: [
            { name: 'target', in: 'path', required: true, schema: { type: 'string', example: 'oak' } },
          ],
          responses: { '200': { description: 'Parameter schema and ready-to-use example payload.' } },
        },
      },
      '/api/v1/validate': {
        post: {
          summary: 'Validate a generation request or canonical recipe without building geometry',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Generate3dRequest' } } },
          },
          responses: { '200': { description: 'Validation result and normalized canonical recipe.' } },
        },
      },
      '/api/v1/generate': {
        post: {
          summary: 'Generate and download a 3D botanical asset (.glb, .obj, .zip, or manifest)',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Generate3dRequest' } } },
          },
          responses: {
            '200': {
              description: 'Binary 3D file (when responseMode=binary) or JSON metadata with downloadUrl (when responseMode=json).',
            },
            '400': { description: 'Validation error describing invalid species, LOD, format, or parameter.' },
          },
        },
      },
      '/api/v1/batch': {
        post: {
          summary: `Generate up to ${MAX_BATCH_ITEMS} 3D assets/variants packed into a single ZIP archive`,
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/BatchGenerateRequest' } } },
          },
          responses: { '200': { description: 'ZIP bundle or JSON metadata with downloadUrl.' } },
        },
      },
      '/api/v1/25d/presets': {
        get: {
          summary: 'List all 10 Game Sprite projection styles, 5 Sprite Stacking presets, and 5 Impostor presets',
          responses: { '200': { description: 'Catalog of 2.5D modes, styles, and presets.' } },
        },
      },
      '/api/v1/generate-25d': {
        post: {
          summary: 'Headlessly render 2.5D Game Sprites, Sprite Stacking slices, or 3-channel Impostor atlases (.zip, .png, or manifest)',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Generate25dRequest' } } },
          },
          responses: {
            '200': { description: 'Binary PNG/ZIP file or JSON metadata with temporary downloadUrl.' },
            '400': { description: 'Validation error describing invalid mode, species, or resolution limits.' },
          },
        },
      },
      '/api/v1/batch-25d': {
        post: {
          summary: `Generate up to ${MAX_25D_BATCH_ITEMS} headless 2.5D spritesheets/stacks/impostors into a single deterministic ZIP archive`,
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Batch25dRequest' } } },
          },
          responses: {
            '200': { description: 'ZIP bundle or JSON metadata with temporary downloadUrl.' },
            '400': { description: 'Validation error or pixel budget exceeded.' },
          },
        },
      },
      '/api/v1/biomes': {
        get: {
          summary: 'List all 4 curated botanical biomes (flower-garden, vegetable-farm, fruit-orchard, mixed-forest) and terrain themes',
          responses: { '200': { description: 'Biome presets catalog, terrain themes, and export formats.' } },
        },
      },
      '/api/v1/generate-biome': {
        post: {
          summary: 'Headlessly compose and export a complete multi-species 3D botanical biome with terrain and world-space physics colliders',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/GenerateBiomeRequest' } } },
          },
          responses: {
            '200': { description: 'Validated GLB, OBJ, OBJ+MTL ZIP, or Manifest JSON (or JSON metadata with downloadUrl).' },
            '400': { description: 'Validation error or placement cap exceeded.' },
          },
        },
      },
      '/api/v1/biomes/share': {
        post: {
          summary: 'Encode a botanical biome preset or custom MapCompositionRecipe into a compact shareable URL token (fgb1_...)',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/GenerateBiomeRequest' } } },
          },
          responses: {
            '200': { description: 'Compact share token, relativeUrl, and full shareUrl.' },
            '400': { description: 'Validation error.' },
          },
        },
      },
      '/api/v1/biomes/share/{token}': {
        get: {
          summary: 'Decode and validate a shareable biome token (fgb1_...) into a canonical MapCompositionRecipe',
          parameters: [
            { name: 'token', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: {
            '200': { description: 'Validated MapCompositionRecipe JSON.' },
            '400': { description: 'Invalid or corrupted share token.' },
          },
        },
      },
      '/api/v1/sdk/typescript': {
        get: {
          summary: 'Download a standalone, zero-dependency TypeScript ESM client SDK (flora-gen-client.ts)',
          responses: { '200': { description: 'TypeScript SDK source file.' } },
        },
      },
      '/api/v1/sdk/python': {
        get: {
          summary: 'Download a standalone, zero-dependency Python 3 client SDK (flora_gen_client.py)',
          responses: { '200': { description: 'Python 3 SDK source file.' } },
        },
      },
      '/api/v1/engines': {
        get: {
          summary: 'List all supported game engine export presets (Godot 4, Unity, Unreal Engine 5) and coordinate conventions',
          responses: { '200': { description: 'Engine presets catalog.' } },
        },
      },
      '/api/v1/generate-engine-pack': {
        post: {
          summary: 'Generate a ready-to-import game engine package ZIP (.glb LODs + .tscn / .meta+C# / UE5 Python + collider manifest)',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/GenerateEnginePackRequest' } } },
          },
          responses: {
            '200': { description: 'Engine package ZIP binary or JSON metadata with downloadUrl.' },
            '400': { description: 'Validation error.' },
          },
        },
      },
      '/api/v1/jobs': {
        get: {
          summary: 'List recent asynchronous generation jobs and queue stats',
          parameters: [
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 48, default: 20 } },
          ],
          responses: { '200': { description: 'List of jobs and queue metrics.' } },
        },
        post: {
          summary: 'Submit a non-blocking asynchronous generation job with optional HMAC-signed HTTPS webhook callback',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/SubmitAsyncJobRequest' } } },
          },
          responses: {
            '202': { description: 'Job accepted and queued.' },
            '400': { description: 'Invalid job payload or blocked webhook URL.' },
            '429': { description: 'Async job queue is currently full.' },
          },
        },
      },
      '/api/v1/jobs/{id}': {
        get: {
          summary: 'Inspect the status, webhook delivery summary, and artifact downloadUrl of an async job',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string', pattern: '^[a-f0-9]{24}$' } },
          ],
          responses: {
            '200': { description: 'Async job record.' },
            '404': { description: 'Job not found or expired.' },
          },
        },
      },
      '/api/v1/artifacts/{id}': {
        get: {
          summary: 'Download a recently generated ephemeral 3D artifact by its 24-hex ID',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string', pattern: '^[a-f0-9]{24}$' } },
          ],
          responses: {
            '200': { description: 'Raw binary file download (.glb, .obj, .zip, or .json).' },
            '404': { description: 'Artifact expired or not found.' },
          },
        },
      },
      '/mcp': {
        post: {
          summary: 'Model Context Protocol (MCP 2025-03-26) Streamable HTTP JSON-RPC 2.0 endpoint for code agents',
          responses: { '200': { description: 'JSON-RPC 2.0 response payload.' } },
        },
      },
    },
  };
}
