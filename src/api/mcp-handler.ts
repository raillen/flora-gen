/**
 * Model Context Protocol (MCP 2025-03-26) JSON-RPC 2.0 dispatcher for Flora Gen.
 * Shared identically by:
 * - Streamable HTTP endpoint (`POST /mcp`) in server.ts
 * - Local stdio MCP server (`scripts/mcp-stdio.ts`) for desktop/CLI code agents
 *
 * Security guarantees:
 * - Strict JSON-RPC 2.0 envelope and method allowlist validation
 * - Path traversal confinement (`path.resolve` + trailing `path.sep` check) when local `outputPath` saving is enabled
 * - Bounded base64 encoding cap (4 MB) so agents are guided to use `downloadUrl` or `outputPath` for large models
 */

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { isRecord } from '../model/assets/contract';
import type { EphemeralArtifactStore } from './artifact-store';
import {
  FLORA_API_CATEGORIES,
  FLORA_EXPORT_FORMATS,
  getCategoryOrSpeciesSchema,
  listCuratedPresets,
  queryFloraCatalog,
} from './flora-catalog';
import {
  MAX_BATCH_ITEMS,
  generateFlora3dAsset,
  generateFlora3dBatchZip,
  parseGenerate3dRequest,
} from './flora-engine';
import {
  FLORA_25D_OUTPUT_FORMATS,
  MAX_25D_BATCH_ITEMS,
  generateFlora25dAsset,
  generateFlora25dBatchZip,
  list25dPresetsAndStyles,
  type Flora25dMode,
} from './flora-25d-engine';
import {
  FLORA_BIOME_EXPORT_FORMATS,
  generateFloraBiome3d,
  listBiomesCatalog,
  resolveBiomeRecipeForShare,
} from './flora-biome-engine';
import { buildBiomeShareUrl } from '../model/assets/biome-share';
import { biomePresets, groundThemes, mapStyles } from '../model/assets/biome-composer';
import { gameSpriteStyleIds } from '../model/assets/game-sprites';
import { environmentalConditions } from '../model/assets/tree';
import { vineSupportModes } from '../model/assets/nature-prop-types';
import { buildFloraOpenApiSpec } from './openapi';
import { generatePythonSdkSource, generateTypeScriptSdkSource } from './sdk-generator';
import {
  ENGINE_PRESET_IDS,
  generateFloraEnginePackZip,
  listEnginePresetsCatalog,
} from './flora-engine-pack';
import {
  ASYNC_JOB_TYPES,
  isValidJobId,
  type AsyncJobManager,
} from './job-queue';

export const MCP_PROTOCOL_VERSION = '2025-03-26';
export const MCP_SERVER_INFO = {
  name: 'flora-gen-3d',
  version: '1.8.0',
} as const;

const MAX_INLINE_BASE64_BYTES = 4 * 1024 * 1024;

export interface McpExecutionContext {
  readonly artifactStore: EphemeralArtifactStore;
  readonly jobManager?: AsyncJobManager;
  readonly publicBaseUrl?: string;
  /** When set (e.g. local stdio MCP mode), allows saving generated binaries inside this base directory only. */
  readonly allowedOutputDir?: string;
}

export interface JsonRpcRequest {
  readonly jsonrpc: '2.0';
  readonly id?: string | number | null;
  readonly method: string;
  readonly params?: unknown;
}

export interface JsonRpcResponse {
  readonly jsonrpc: '2.0';
  readonly id: string | number | null;
  readonly result?: unknown;
  readonly error?: {
    readonly code: number;
    readonly message: string;
    readonly data?: unknown;
  };
}

/**
 * Resolves a user-supplied relative output path strictly inside `baseDir`,
 * blocking absolute escapes and `../` traversal via canonical separator check.
 */
export function resolveConfinedOutputPath(baseDir: string, requestedPath: string): string {
  const trimmed = requestedPath.trim();
  if (!trimmed || trimmed.includes('\0')) {
    throw new Error('outputPath inválido.');
  }
  const normalizedBase = resolve(baseDir);
  const resolvedTarget = resolve(normalizedBase, trimmed);
  const boundaryPrefix = normalizedBase.endsWith(sep) ? normalizedBase : `${normalizedBase}${sep}`;
  if (!resolvedTarget.startsWith(boundaryPrefix)) {
    throw new Error(
      `Acesso negado: outputPath deve permanecer dentro do diretório permitido (${normalizedBase}).`,
    );
  }
  return resolvedTarget;
}

export const MCP_TOOL_DEFINITIONS = [
  {
    name: 'flora_list_catalog',
    description:
      'List and search all 312 3D botanical species & detached produce items supported by Flora Gen across 11 categories (trees, shrubs, aquatic, flowers, grasses, wild-flora, vegetables, fruits, herbs, vines, produce).',
    inputSchema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: ['all', ...FLORA_API_CATEGORIES],
          description: 'Filter by botanical category.',
        },
        search: {
          type: 'string',
          description: 'Optional case/accent-insensitive search query (e.g. "ipe", "wisteria", "wheat", "glow-thistle", "produce-avocado").',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 600,
          default: 50,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'flora_list_curated_presets',
    description:
      'List the 16 ready-to-use curated showcase tree presets (Sakura, Golden Ginkgo, Snowy Cedar, Ancient Olive, Red Mangrove, Dragon Tree, Golden Ipê, Cozy Bonsai, Giant Bamboo, Savanna Acacia, Burned Ashwood, etc.).',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'flora_get_species_schema',
    description:
      'Inspect valid parameters, ranges, visual styles, and a ready-to-use JSON example for any category or species ID.',
    inputSchema: {
      type: 'object',
      required: ['target'],
      properties: {
        target: {
          type: 'string',
          description: 'Category name (e.g. "trees", "flowers") or species ID (e.g. "oak", "ipe-yellow", "sunflower").',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'flora_validate_recipe',
    description:
      'Validate species, style, LOD, format, and parameter overrides before generating a 3D model. Returns the normalized canonical Flora Gen recipe.',
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string', enum: [...FLORA_API_CATEGORIES] },
        species: { type: 'string' },
        presetId: { type: 'string' },
        seed: { type: 'string' },
        style: { type: 'string', enum: ['faceted', 'stylized', 'cartoon', 'realistic'] },
        lod: { type: 'integer', enum: [0, 1, 2] },
        format: { type: 'string', enum: [...FLORA_EXPORT_FORMATS] },
        subType: { type: 'string', description: 'Optional cultivar/variety ID.' },
        presentation: { type: 'string', enum: ['whole', 'halved', 'cluster'] },
        ripeness: { type: 'string', enum: ['unripe', 'ripe', 'overripe', 'rotten'] },
        supportMode: { type: 'string', enum: [...vineSupportModes] },
        parameters: { type: 'object', additionalProperties: true },
        recipe: { type: 'object', additionalProperties: true },
      },
    },
  },
  {
    name: 'flora_generate_3d_asset',
    description:
      'Generate a complete, validated 3D botanical asset (.glb with capsule colliders, .obj, .obj+.mtl .zip, Multi-LOD 0/1/2 .zip, or manifest JSON). Supports all 312 species across 11 categories including climbing vines (wall/arch/hanging/ground) & detached produce. Returns metadata, geometry stats, direct HTTP downloadUrl, optional base64, and (in local stdio mode) can write directly to outputPath.',
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string', enum: [...FLORA_API_CATEGORIES] },
        species: {
          type: 'string',
          description: 'Species or variant ID (e.g. "oak", "wisteria-vine", "wheat", "glow-thistle", "produce-avocado").',
        },
        presetId: {
          type: 'string',
          description: 'Optional curated preset ID from flora_list_curated_presets.',
        },
        seed: { type: 'string', description: 'Deterministic seed string (e.g. "FOREST-01").' },
        style: {
          type: 'string',
          enum: ['faceted', 'stylized', 'cartoon', 'realistic'],
          description: 'PBR Studio ("faceted"/"stylized") or Cartoon Cozy ("cartoon").',
        },
        lod: { type: 'integer', enum: [0, 1, 2], default: 1 },
        format: { type: 'string', enum: [...FLORA_EXPORT_FORMATS], default: 'glb' },
        filename: { type: 'string', description: 'Optional filename stem without extension.' },
        subType: { type: 'string', description: 'Optional cultivar/variety ID.' },
        presentation: {
          type: 'string',
          enum: ['whole', 'halved', 'cluster'],
          description: 'Detached produce presentation mode (whole, halved cross-section, or cluster).',
        },
        ripeness: {
          type: 'string',
          enum: ['unripe', 'ripe', 'overripe', 'rotten'],
          description: 'Detached produce ripeness / survival spoilage state.',
        },
        supportMode: {
          type: 'string',
          enum: [...vineSupportModes],
          description: 'Climbing vine support mode (wall, arch, hanging, or ground) for category="vines".',
        },
        parameters: { type: 'object', additionalProperties: true },
        recipe: { type: 'object', additionalProperties: true },
        includeBase64: {
          type: 'boolean',
          default: false,
          description: 'Include base64 binary payload inline when file size <= 4 MB.',
        },
        outputPath: {
          type: 'string',
          description:
            'Local stdio mode only: relative path inside the working directory where the generated file will be saved (e.g. "assets/trees/oak.glb").',
        },
      },
    },
  },
  {
    name: 'flora_generate_batch_zip',
    description:
      `Generate a ZIP bundle containing 1 to ${MAX_BATCH_ITEMS} 3D assets (different species, seeds, or LODs) plus per-asset manifests and batch-manifest.json.`,
    inputSchema: {
      type: 'object',
      required: ['items'],
      properties: {
        filename: { type: 'string', default: 'flora-gen-batch-pack' },
        items: {
          type: 'array',
          minItems: 1,
          maxItems: MAX_BATCH_ITEMS,
          items: { type: 'object', additionalProperties: true },
        },
        outputPath: {
          type: 'string',
          description: 'Local stdio mode only: relative path inside working directory to save the ZIP file.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'flora_list_25d_presets',
    description:
      'List all 10 Game Sprite projection styles (Top-Down 90/60/45, Sidescroll, Isometric 2:1, True Isometric, Trimetric, Cavalier, HD-2D), 5 Sprite Stacking presets, and 5 Impostor 2.5D/LOD3 presets.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'flora_generate_25d_sprites',
    description:
      'Headlessly render a multi-direction, wind-animated 2D/2.5D Game Spritesheet (with optional Pixel Art quantization, outline, ground shadow, and paired 2D Normal Map) in any of the 10 game projection styles.',
    inputSchema: {
      type: 'object',
      properties: {
        species: { type: 'string', description: 'Species or variant ID (e.g. "oak", "ipe-yellow", "sunflower", "pine").' },
        category: { type: 'string', enum: [...FLORA_API_CATEGORIES] },
        presetId: { type: 'string' },
        seed: { type: 'string' },
        style: { type: 'string', enum: ['faceted', 'stylized', 'cartoon', 'realistic'] },
        lod: { type: 'integer', enum: [0, 1, 2], default: 1 },
        subType: { type: 'string', description: 'Optional cultivar/variety ID.' },
        supportMode: { type: 'string', enum: [...vineSupportModes] },
        styleId: { type: 'string', enum: [...gameSpriteStyleIds], default: 'isometric-2to1' },
        directions: { type: 'integer', enum: [1, 2, 4, 8, 16], default: 4 },
        animFrames: { type: 'integer', enum: [1, 4, 6, 8, 12], default: 4 },
        windStrength: { type: 'number', minimum: 0, maximum: 1, default: 0.45 },
        frameResolution: { type: 'integer', minimum: 32, maximum: 256, default: 96 },
        pixelArtMode: { type: 'boolean', default: true },
        colorLevels: { type: 'integer', minimum: 6, maximum: 32, default: 18 },
        outlinePixels: { type: 'integer', minimum: 0, maximum: 2, default: 1 },
        castGroundShadow: { type: 'boolean', default: true },
        includeNormalMap: { type: 'boolean', default: true },
        outputFormat: { type: 'string', enum: [...FLORA_25D_OUTPUT_FORMATS], default: 'zip' },
        filename: { type: 'string' },
        includeBase64: { type: 'boolean', default: false },
        outputPath: { type: 'string', description: 'Local stdio mode only: relative path inside working directory.' },
      },
    },
  },
  {
    name: 'flora_generate_sprite_stack',
    description:
      'Headlessly slice any 3D botanical species into horizontal 2.5D Sprite Stacking cross-sections (16–64 slices, strip or compact grid) with PNG spritesheet, JSON manifest, and HTML5 Canvas turntable preview.',
    inputSchema: {
      type: 'object',
      properties: {
        species: { type: 'string' },
        category: { type: 'string', enum: [...FLORA_API_CATEGORIES] },
        presetId: { type: 'string' },
        seed: { type: 'string' },
        style: { type: 'string', enum: ['faceted', 'stylized', 'cartoon', 'realistic'] },
        lod: { type: 'integer', enum: [0, 1, 2], default: 1 },
        preset: { type: 'string', description: 'classic-25d-32 | retro-gba-24 | pico-mini-16 | hd2d-botanical-48 | ultra-voxel-64' },
        sliceCount: { type: 'integer', minimum: 8, maximum: 64, default: 24 },
        sliceResolution: { type: 'integer', minimum: 24, maximum: 128, default: 64 },
        sheetLayout: { type: 'string', enum: ['horizontal-strip', 'vertical-strip', 'compact-grid'], default: 'horizontal-strip' },
        pixelArtMode: { type: 'boolean', default: true },
        outlinePixels: { type: 'integer', minimum: 0, maximum: 2, default: 1 },
        outputFormat: { type: 'string', enum: [...FLORA_25D_OUTPUT_FORMATS], default: 'zip' },
        filename: { type: 'string' },
        includeBase64: { type: 'boolean', default: false },
        outputPath: { type: 'string', description: 'Local stdio mode only: relative path inside working directory.' },
      },
    },
  },
  {
    name: 'flora_generate_impostor',
    description:
      'Headlessly bake a 3-channel multiview Impostor atlas (Albedo + World Normal + Linear Depth) in octahedral hemisphere, octahedral full sphere, or 2.5D turntable mode ready for Godot, Unity, Unreal, or Three.js.',
    inputSchema: {
      type: 'object',
      properties: {
        species: { type: 'string' },
        category: { type: 'string', enum: [...FLORA_API_CATEGORIES] },
        presetId: { type: 'string' },
        seed: { type: 'string' },
        style: { type: 'string', enum: ['faceted', 'stylized', 'cartoon', 'realistic'] },
        lod: { type: 'integer', enum: [0, 1, 2], default: 1 },
        preset: { type: 'string', description: 'lod3-octahedral | hd2d-turntable-16 | isometric-8dir | retro-doom-8dir | topdown-rts-16' },
        projectionMode: { type: 'string', enum: ['octahedral-hemi', 'octahedral-full', 'turntable-25d'] },
        gridCols: { type: 'integer', minimum: 1, maximum: 8, default: 4 },
        gridRows: { type: 'integer', minimum: 1, maximum: 8, default: 4 },
        frameResolution: { type: 'integer', minimum: 32, maximum: 256, default: 96 },
        elevationDeg: { type: 'number', minimum: 0, maximum: 85 },
        outputFormat: { type: 'string', enum: [...FLORA_25D_OUTPUT_FORMATS], default: 'zip' },
        filename: { type: 'string' },
        includeBase64: { type: 'boolean', default: false },
        outputPath: { type: 'string', description: 'Local stdio mode only: relative path inside working directory.' },
      },
    },
  },
  {
    name: 'flora_generate_batch_25d_zip',
    description: `Headlessly render up to ${MAX_25D_BATCH_ITEMS} species into 2.5D Game Sprites, Sprite Stacks, or Impostor atlases and bundle all PNGs + manifests into one ZIP archive.`,
    inputSchema: {
      type: 'object',
      required: ['items'],
      properties: {
        filename: { type: 'string', default: 'flora-gen-25d-batch' },
        defaults: {
          type: 'object',
          additionalProperties: true,
          description: 'Shared 2.5D defaults applied to every item (mode, styleId, preset, frameResolution, directions, animFrames, etc.).',
        },
        items: {
          type: 'array',
          minItems: 1,
          maxItems: MAX_25D_BATCH_ITEMS,
          items: {
            type: 'object',
            properties: {
              species: { type: 'string' },
              mode: { type: 'string', enum: ['game-sprites', 'sprite-stack', 'impostor'] },
              seed: { type: 'string' },
              styleId: { type: 'string', enum: [...gameSpriteStyleIds] },
              preset: { type: 'string' },
              frameResolution: { type: 'integer', minimum: 32, maximum: 256 },
            },
          },
        },
        outputPath: { type: 'string', description: 'Local stdio mode only: relative path inside working directory.' },
      },
    },
  },
  {
    name: 'flora_list_biomes',
    description:
      'List all 4 curated 3D botanical biomes ("Montar Mapa": flower-garden, vegetable-farm, fruit-orchard, mixed-forest), terrain themes, environmental conditions, and export formats.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'flora_generate_biome_3d',
    description:
      'Headlessly generate a complete multi-species 3D botanical biome scene ("Montar Mapa") with procedural terrain, climate condition, tree growth simulation, and world-space physics colliders exported as GLB, OBJ, OBJ+MTL ZIP, or Manifest.',
    inputSchema: {
      type: 'object',
      properties: {
        preset: { type: 'string', enum: [...biomePresets], default: 'mixed-forest' },
        seed: { type: 'string' },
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
        includeBase64: { type: 'boolean', default: false },
        outputPath: { type: 'string', description: 'Local stdio mode only: relative path inside working directory.' },
      },
    },
  },
  {
    name: 'flora_create_biome_share_link',
    description:
      'Encode a botanical biome preset or custom MapCompositionRecipe into a compact shareable URL (`?props=composer&biome=fgb1_...`) that opens directly in Flora Gen Montar Mapa.',
    inputSchema: {
      type: 'object',
      properties: {
        preset: { type: 'string', enum: [...biomePresets], default: 'mixed-forest' },
        seed: { type: 'string' },
        style: { type: 'string', enum: [...mapStyles], default: 'stylized' },
        lod: { type: 'integer', enum: [0, 1, 2], default: 1 },
        density: { type: 'number', minimum: 0.25, maximum: 1, default: 0.65 },
        plotRadius: { type: 'number', minimum: 3, maximum: 14 },
        showGround: { type: 'boolean', default: true },
        groundTheme: { type: 'string', enum: [...groundThemes] },
        environmentCondition: { type: 'string', enum: [...environmentalConditions], default: 'none' },
        forestAgeYears: { type: 'integer', minimum: 0, maximum: 120, default: 0 },
      },
    },
  },
  {
    name: 'flora_list_engine_presets',
    description:
      'List ready-to-import game engine export presets (Godot 4, Unity, Unreal Engine 5) with coordinate conventions, unit scales, and generated sidecar files.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'flora_generate_engine_pack',
    description:
      'Generate a complete engine-ready ZIP package for Godot 4 (.tscn + GLBs + CapsuleShape3D), Unity (.meta + C# LODGroup/Collider importer + GLBs), or Unreal Engine 5 (Editor Python Interchange script + cm Z-up collider manifest + GLBs).',
    inputSchema: {
      type: 'object',
      properties: {
        engine: { type: 'string', enum: [...ENGINE_PRESET_IDS], default: 'godot4' },
        category: { type: 'string', enum: [...FLORA_API_CATEGORIES] },
        species: { type: 'string', description: 'Species ID (e.g. "oak", "ipe-yellow", "sunflower").' },
        presetId: { type: 'string' },
        seed: { type: 'string' },
        style: { type: 'string', enum: ['faceted', 'stylized', 'cartoon', 'realistic'] },
        lod: { type: 'integer', enum: [0, 1, 2], default: 0 },
        subType: { type: 'string', description: 'Optional cultivar/variety ID.' },
        supportMode: { type: 'string', enum: [...vineSupportModes] },
        includeMultiLod: { type: 'boolean', description: 'Include LOD 0/1/2 GLBs (default true for trees).' },
        filename: { type: 'string' },
        includeBase64: { type: 'boolean', default: false },
        outputPath: { type: 'string', description: 'Local stdio mode only: relative path inside working directory.' },
      },
    },
  },
  {
    name: 'flora_submit_async_job',
    description:
      'Queue a non-blocking asynchronous generation job (generate-3d, batch-3d, generate-25d, batch-25d, generate-biome, or engine-pack) with optional HTTPS webhook callback.',
    inputSchema: {
      type: 'object',
      required: ['type', 'payload'],
      properties: {
        type: { type: 'string', enum: [...ASYNC_JOB_TYPES] },
        payload: { type: 'object', additionalProperties: true },
        webhookUrl: { type: 'string', description: 'Optional public HTTPS callback URL.' },
      },
    },
  },
  {
    name: 'flora_get_job_status',
    description:
      'Inspect the status, result artifact downloadUrl, and webhook delivery summary of an asynchronous job by ID (or omit jobId to list recent jobs).',
    inputSchema: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: '24-hex job ID returned by flora_submit_async_job.' },
      },
      additionalProperties: false,
    },
  },
] as const;

export const MCP_RESOURCES = [
  {
    uri: 'flora://catalog',
    name: 'Flora Gen 3D Species Catalog',
    description: 'Complete catalog of all 312 3D botanical species & detached produce across 11 categories.',
    mimeType: 'application/json',
  },
  {
    uri: 'flora://presets',
    name: 'Flora Gen Curated Showcase Presets',
    description: '10 curated showcase tree recipes ready for 1-call 3D generation.',
    mimeType: 'application/json',
  },
  {
    uri: 'flora://25d-presets',
    name: 'Flora Gen 2.5D Styles & Presets',
    description: 'All 10 Game Sprite camera styles, 5 Sprite Stacking presets, and 5 Impostor presets.',
    mimeType: 'application/json',
  },
  {
    uri: 'flora://biomes',
    name: 'Flora Gen Botanical Biomes Catalog',
    description: 'All 4 curated multi-species 3D biomes ("Montar Mapa"), terrain themes, and environmental options.',
    mimeType: 'application/json',
  },
  {
    uri: 'flora://openapi',
    name: 'Flora Gen OpenAPI 3.1 Specification',
    description: 'OpenAPI 3.1 REST API specification for programmatic 3D, 2.5D, and Biome integration.',
    mimeType: 'application/json',
  },
  {
    uri: 'flora://sdk-typescript',
    name: 'Flora Gen TypeScript Client SDK',
    description: 'Standalone zero-dependency TypeScript ESM client (flora-gen-client.ts) for /api/v1/*.',
    mimeType: 'text/typescript',
  },
  {
    uri: 'flora://sdk-python',
    name: 'Flora Gen Python 3 Client SDK',
    description: 'Standalone zero-dependency Python 3 client (flora_gen_client.py) using only stdlib.',
    mimeType: 'text/x-python',
  },
  {
    uri: 'flora://engines',
    name: 'Flora Gen Game Engine Export Presets',
    description: 'Godot 4, Unity, and Unreal Engine 5 export conventions, coordinate systems, and sidecar files.',
    mimeType: 'application/json',
  },
] as const;

function jsonRpcError(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown,
): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: {
      code,
      message,
      ...(data !== undefined ? { data } : {}),
    },
  };
}

function toolSuccess(payload: unknown): {
  readonly content: readonly { readonly type: 'text'; readonly text: string }[];
  readonly structuredContent: unknown;
} {
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(payload, null, 2),
      },
    ],
    structuredContent: payload,
  };
}

function toolError(message: string): {
  readonly isError: true;
  readonly content: readonly { readonly type: 'text'; readonly text: string }[];
} {
  return {
    isError: true,
    content: [{ type: 'text', text: message }],
  };
}

async function executeMcpToolCall(
  name: string,
  rawArgs: unknown,
  ctx: McpExecutionContext,
): Promise<unknown> {
  const args = isRecord(rawArgs) ? rawArgs : {};

  if (name === 'flora_list_catalog') {
    const result = queryFloraCatalog({
      category: typeof args.category === 'string' ? args.category : undefined,
      search: typeof args.search === 'string' ? args.search : undefined,
      limit: typeof args.limit === 'number' ? args.limit : 50,
    });
    return toolSuccess(result);
  }

  if (name === 'flora_list_curated_presets') {
    return toolSuccess({ presets: listCuratedPresets() });
  }

  if (name === 'flora_get_species_schema') {
    if (typeof args.target !== 'string' || !args.target.trim()) {
      return toolError('Parâmetro obrigatório "target" ausente (ex.: "oak", "trees", "sunflower").');
    }
    return toolSuccess(getCategoryOrSpeciesSchema(args.target.trim()));
  }

  if (name === 'flora_validate_recipe') {
    const validated = parseGenerate3dRequest(args);
    return toolSuccess({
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
  }

  if (name === 'flora_generate_3d_asset') {
    const generated = await generateFlora3dAsset(args);
    const artifact = ctx.artifactStore.put({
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

    let savedToPath: string | undefined;
    if (typeof args.outputPath === 'string' && args.outputPath.trim().length > 0) {
      if (!ctx.allowedOutputDir) {
        return toolError(
          'outputPath só está disponível no modo MCP stdio local (npm run mcp). Em modo HTTP remoto, baixe o arquivo via downloadUrl.',
        );
      }
      const target = resolveConfinedOutputPath(ctx.allowedOutputDir, args.outputPath);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, generated.bytes);
      savedToPath = target;
    }

    const downloadPath = `/api/v1/artifacts/${artifact.id}`;
    const downloadUrl = ctx.publicBaseUrl
      ? `${ctx.publicBaseUrl.replace(/\/+$/, '')}${downloadPath}`
      : downloadPath;

    const includeBase64 = args.includeBase64 === true;
    let base64: string | undefined;
    let base64OmittedReason: string | undefined;
    if (includeBase64) {
      if (generated.byteLength <= MAX_INLINE_BASE64_BYTES) {
        base64 = Buffer.from(generated.bytes).toString('base64');
      } else {
        base64OmittedReason = `Arquivo (${generated.byteLength} bytes) excede o limite inline de 4 MB; use downloadUrl ou outputPath.`;
      }
    }

    return toolSuccess({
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
      downloadUrl,
      curlDownload: `curl -L "${downloadUrl}" -o "${generated.filename}"`,
      ...(savedToPath ? { savedToPath } : {}),
      ...(base64 ? { base64 } : {}),
      ...(base64OmittedReason ? { base64OmittedReason } : {}),
      geometry: generated.manifest.geometry,
      bounds: generated.manifest.bounds,
      capsuleColliderCount: generated.manifest.collision.capsules.length,
      manifest: generated.manifest,
    });
  }

  if (name === 'flora_generate_batch_zip') {
    const batch = await generateFlora3dBatchZip(args);
    const artifact = ctx.artifactStore.put({
      filename: batch.filename,
      mimeType: batch.mimeType,
      bytes: batch.bytes,
      metadata: {
        itemCount: batch.items.length,
      },
    });

    let savedToPath: string | undefined;
    if (typeof args.outputPath === 'string' && args.outputPath.trim().length > 0) {
      if (!ctx.allowedOutputDir) {
        return toolError(
          'outputPath só está disponível no modo MCP stdio local (npm run mcp). Em modo HTTP remoto, baixe o arquivo via downloadUrl.',
        );
      }
      const target = resolveConfinedOutputPath(ctx.allowedOutputDir, args.outputPath);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, batch.bytes);
      savedToPath = target;
    }

    const downloadPath = `/api/v1/artifacts/${artifact.id}`;
    const downloadUrl = ctx.publicBaseUrl
      ? `${ctx.publicBaseUrl.replace(/\/+$/, '')}${downloadPath}`
      : downloadPath;

    return toolSuccess({
      artifactId: artifact.id,
      filename: batch.filename,
      mimeType: batch.mimeType,
      byteLength: batch.byteLength,
      generationTimeMs: batch.generationTimeMs,
      downloadPath,
      downloadUrl,
      curlDownload: `curl -L "${downloadUrl}" -o "${batch.filename}"`,
      ...(savedToPath ? { savedToPath } : {}),
      items: batch.items,
    });
  }

  if (name === 'flora_list_25d_presets') {
    return toolSuccess(list25dPresetsAndStyles());
  }

  if (
    name === 'flora_generate_25d_sprites'
    || name === 'flora_generate_sprite_stack'
    || name === 'flora_generate_impostor'
  ) {
    const modeMap: Record<string, Flora25dMode> = {
      flora_generate_25d_sprites: 'game-sprites',
      flora_generate_sprite_stack: 'sprite-stack',
      flora_generate_impostor: 'impostor',
    };
    const generated = await generateFlora25dAsset({
      ...args,
      mode: modeMap[name],
    });
    const artifact = ctx.artifactStore.put({
      filename: generated.filename,
      mimeType: generated.mimeType,
      bytes: generated.bytes,
      metadata: {
        mode: generated.mode,
        category: generated.category,
        species: generated.species,
        seed: generated.seed,
        outputFormat: generated.outputFormat,
      },
    });

    let savedToPath: string | undefined;
    if (typeof args.outputPath === 'string' && args.outputPath.trim().length > 0) {
      if (!ctx.allowedOutputDir) {
        return toolError(
          'outputPath só está disponível no modo MCP stdio local (npm run mcp). Em modo HTTP remoto, baixe o arquivo via downloadUrl.',
        );
      }
      const target = resolveConfinedOutputPath(ctx.allowedOutputDir, args.outputPath);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, generated.bytes);
      savedToPath = target;
    }

    const downloadPath = `/api/v1/artifacts/${artifact.id}`;
    const downloadUrl = ctx.publicBaseUrl
      ? `${ctx.publicBaseUrl.replace(/\/+$/, '')}${downloadPath}`
      : downloadPath;

    const includeBase64 = args.includeBase64 === true;
    let base64: string | undefined;
    let base64OmittedReason: string | undefined;
    if (includeBase64) {
      if (generated.byteLength <= MAX_INLINE_BASE64_BYTES) {
        base64 = Buffer.from(generated.bytes).toString('base64');
      } else {
        base64OmittedReason = `Arquivo (${generated.byteLength} bytes) excede o limite inline de 4 MB; use downloadUrl ou outputPath.`;
      }
    }

    return toolSuccess({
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
      downloadUrl,
      curlDownload: `curl -L "${downloadUrl}" -o "${generated.filename}"`,
      ...(savedToPath ? { savedToPath } : {}),
      ...(base64 ? { base64 } : {}),
      ...(base64OmittedReason ? { base64OmittedReason } : {}),
      manifest: generated.manifest,
    });
  }

  if (name === 'flora_generate_batch_25d_zip') {
    const batch = await generateFlora25dBatchZip(args);
    const artifact = ctx.artifactStore.put({
      filename: batch.filename,
      mimeType: batch.mimeType,
      bytes: batch.bytes,
      metadata: {
        itemCount: batch.items.length,
        totalPixels: batch.totalPixels,
      },
    });

    let savedToPath: string | undefined;
    if (typeof args.outputPath === 'string' && args.outputPath.trim().length > 0) {
      if (!ctx.allowedOutputDir) {
        return toolError(
          'outputPath só está disponível no modo MCP stdio local (npm run mcp). Em modo HTTP remoto, baixe o arquivo via downloadUrl.',
        );
      }
      const target = resolveConfinedOutputPath(ctx.allowedOutputDir, args.outputPath);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, batch.bytes);
      savedToPath = target;
    }

    const downloadPath = `/api/v1/artifacts/${artifact.id}`;
    const downloadUrl = ctx.publicBaseUrl
      ? `${ctx.publicBaseUrl.replace(/\/+$/, '')}${downloadPath}`
      : downloadPath;

    return toolSuccess({
      artifactId: artifact.id,
      filename: batch.filename,
      mimeType: batch.mimeType,
      byteLength: batch.byteLength,
      totalPixels: batch.totalPixels,
      generationTimeMs: batch.generationTimeMs,
      downloadPath,
      downloadUrl,
      curlDownload: `curl -L "${downloadUrl}" -o "${batch.filename}"`,
      ...(savedToPath ? { savedToPath } : {}),
      items: batch.items,
    });
  }

  if (name === 'flora_list_biomes') {
    return toolSuccess(listBiomesCatalog());
  }

  if (name === 'flora_generate_biome_3d') {
    const generated = await generateFloraBiome3d(args);
    const artifact = ctx.artifactStore.put({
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

    let savedToPath: string | undefined;
    if (typeof args.outputPath === 'string' && args.outputPath.trim().length > 0) {
      if (!ctx.allowedOutputDir) {
        return toolError(
          'outputPath só está disponível no modo MCP stdio local (npm run mcp). Em modo HTTP remoto, baixe o arquivo via downloadUrl.',
        );
      }
      const target = resolveConfinedOutputPath(ctx.allowedOutputDir, args.outputPath);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, generated.bytes);
      savedToPath = target;
    }

    const downloadPath = `/api/v1/artifacts/${artifact.id}`;
    const downloadUrl = ctx.publicBaseUrl
      ? `${ctx.publicBaseUrl.replace(/\/+$/, '')}${downloadPath}`
      : downloadPath;

    const includeBase64 = args.includeBase64 === true;
    let base64: string | undefined;
    let base64OmittedReason: string | undefined;
    if (includeBase64) {
      if (generated.byteLength <= MAX_INLINE_BASE64_BYTES) {
        base64 = Buffer.from(generated.bytes).toString('base64');
      } else {
        base64OmittedReason = `Arquivo (${generated.byteLength} bytes) excede o limite inline de 4 MB; use downloadUrl ou outputPath.`;
      }
    }

    return toolSuccess({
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
      downloadUrl,
      curlDownload: `curl -L "${downloadUrl}" -o "${generated.filename}"`,
      ...(savedToPath ? { savedToPath } : {}),
      ...(base64 ? { base64 } : {}),
      ...(base64OmittedReason ? { base64OmittedReason } : {}),
      manifest: generated.manifest,
    });
  }

  if (name === 'flora_create_biome_share_link') {
    const recipe = resolveBiomeRecipeForShare(args);
    const shared = buildBiomeShareUrl(recipe, ctx.publicBaseUrl ?? '');
    return toolSuccess({
      token: shared.token,
      relativeUrl: shared.relativeUrl,
      shareUrl: shared.url,
      compactPresetMode: shared.compactPresetMode,
      preset: recipe.preset,
      seed: recipe.seed,
      plantCount: recipe.placements.length,
      tokenLength: shared.token.length,
    });
  }

  if (name === 'flora_list_engine_presets') {
    return toolSuccess(listEnginePresetsCatalog());
  }

  if (name === 'flora_generate_engine_pack') {
    const generated = await generateFloraEnginePackZip(args);
    const artifact = ctx.artifactStore.put({
      filename: generated.filename,
      mimeType: generated.mimeType,
      bytes: generated.bytes,
      metadata: {
        engine: generated.engine,
        species: generated.species,
        seed: generated.seed,
        lods: generated.lods,
      },
    });

    let savedToPath: string | undefined;
    if (typeof args.outputPath === 'string' && args.outputPath.trim().length > 0) {
      if (!ctx.allowedOutputDir) {
        return toolError(
          'outputPath só está disponível no modo MCP stdio local (npm run mcp). Em modo HTTP remoto, baixe o arquivo via downloadUrl.',
        );
      }
      const target = resolveConfinedOutputPath(ctx.allowedOutputDir, args.outputPath);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, generated.bytes);
      savedToPath = target;
    }

    const downloadPath = `/api/v1/artifacts/${artifact.id}`;
    const downloadUrl = ctx.publicBaseUrl
      ? `${ctx.publicBaseUrl.replace(/\/+$/, '')}${downloadPath}`
      : downloadPath;

    const includeBase64 = args.includeBase64 === true;
    let base64: string | undefined;
    let base64OmittedReason: string | undefined;
    if (includeBase64) {
      if (generated.byteLength <= MAX_INLINE_BASE64_BYTES) {
        base64 = Buffer.from(generated.bytes).toString('base64');
      } else {
        base64OmittedReason = `Arquivo (${generated.byteLength} bytes) excede o limite inline de 4 MB; use downloadUrl ou outputPath.`;
      }
    }

    return toolSuccess({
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
      downloadUrl,
      curlDownload: `curl -L "${downloadUrl}" -o "${generated.filename}"`,
      ...(savedToPath ? { savedToPath } : {}),
      ...(base64 ? { base64 } : {}),
      ...(base64OmittedReason ? { base64OmittedReason } : {}),
      manifest: generated.manifest,
    });
  }

  if (name === 'flora_submit_async_job') {
    if (!ctx.jobManager) {
      return toolError('Fila assíncrona disponível apenas no servidor HTTP (server.ts).');
    }
    const job = await ctx.jobManager.submit({
      type: args.type,
      payload: args.payload,
      webhookUrl: args.webhookUrl,
      publicBaseUrl: ctx.publicBaseUrl,
    });
    return toolSuccess({
      job,
      statusUrl: ctx.publicBaseUrl ? `${ctx.publicBaseUrl.replace(/\/+$/, '')}/api/v1/jobs/${job.id}` : `/api/v1/jobs/${job.id}`,
    });
  }

  if (name === 'flora_get_job_status') {
    if (!ctx.jobManager) {
      return toolError('Fila assíncrona disponível apenas no servidor HTTP (server.ts).');
    }
    if (typeof args.jobId === 'string' && args.jobId.trim().length > 0) {
      const jobId = args.jobId.trim();
      if (!isValidJobId(jobId)) {
        return toolError('jobId inválido.');
      }
      const job = ctx.jobManager.get(jobId);
      if (!job) {
        return toolError('Job não encontrado ou expirado.');
      }
      return toolSuccess({ job });
    }
    return toolSuccess({
      jobs: ctx.jobManager.list(20),
      stats: ctx.jobManager.stats(),
    });
  }

  throw new Error(`Tool MCP desconhecida: "${name}".`);
}

/**
 * Handles a single JSON-RPC 2.0 MCP message and returns a JsonRpcResponse,
 * or `null` for notifications (requests without an `id`).
 */
export async function handleMcpJsonRpcMessage(
  rawMessage: unknown,
  ctx: McpExecutionContext,
): Promise<JsonRpcResponse | null> {
  if (!isRecord(rawMessage) || rawMessage.jsonrpc !== '2.0' || typeof rawMessage.method !== 'string') {
    return jsonRpcError(null, -32600, 'Invalid JSON-RPC 2.0 request.');
  }

  const hasId = Object.prototype.hasOwnProperty.call(rawMessage, 'id') && rawMessage.id !== undefined;
  const id = hasId
    ? (typeof rawMessage.id === 'string' || typeof rawMessage.id === 'number' || rawMessage.id === null
        ? rawMessage.id
        : null)
    : null;
  const method = rawMessage.method;
  const params = rawMessage.params;

  // Notifications have no id and expect no JSON-RPC response body
  if (!hasId || method.startsWith('notifications/')) {
    return null;
  }

  try {
    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
          },
          serverInfo: MCP_SERVER_INFO,
          instructions:
            'Flora Gen 3D MCP Server: use flora_list_catalog to discover 312 botanical species across 11 categories, flora_get_species_schema to inspect parameters, and flora_generate_3d_asset to generate validated .glb, .obj, or Multi-LOD .zip files.',
        },
      };
    }

    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }

    if (method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: { tools: MCP_TOOL_DEFINITIONS },
      };
    }

    if (method === 'tools/call') {
      if (!isRecord(params) || typeof params.name !== 'string') {
        return jsonRpcError(id, -32602, 'Invalid params: tools/call requires "name".');
      }
      try {
        const result = await executeMcpToolCall(params.name, params.arguments, ctx);
        return { jsonrpc: '2.0', id, result };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro interno ao executar tool MCP.';
        return { jsonrpc: '2.0', id, result: toolError(message) };
      }
    }

    if (method === 'resources/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: { resources: MCP_RESOURCES },
      };
    }

    if (method === 'resources/read') {
      if (!isRecord(params) || typeof params.uri !== 'string') {
        return jsonRpcError(id, -32602, 'Invalid params: resources/read requires "uri".');
      }
      const uri = params.uri;
      let text: string;
      let mimeType = 'application/json';
      if (uri === 'flora://catalog') {
        text = JSON.stringify(queryFloraCatalog({ limit: 500 }), null, 2);
      } else if (uri === 'flora://presets') {
        text = JSON.stringify({ presets: listCuratedPresets() }, null, 2);
      } else if (uri === 'flora://25d-presets') {
        text = JSON.stringify(list25dPresetsAndStyles(), null, 2);
      } else if (uri === 'flora://biomes') {
        text = JSON.stringify(listBiomesCatalog(), null, 2);
      } else if (uri === 'flora://openapi') {
        text = JSON.stringify(buildFloraOpenApiSpec(ctx.publicBaseUrl ?? 'http://localhost:3000'), null, 2);
      } else if (uri === 'flora://sdk-typescript') {
        mimeType = 'text/typescript';
        text = generateTypeScriptSdkSource(ctx.publicBaseUrl ?? 'http://localhost:3000');
      } else if (uri === 'flora://sdk-python') {
        mimeType = 'text/x-python';
        text = generatePythonSdkSource(ctx.publicBaseUrl ?? 'http://localhost:3000');
      } else if (uri === 'flora://engines') {
        text = JSON.stringify(listEnginePresetsCatalog(), null, 2);
      } else {
        return jsonRpcError(id, -32002, `Resource não encontrado: "${uri}".`);
      }

      return {
        jsonrpc: '2.0',
        id,
        result: {
          contents: [
            {
              uri,
              mimeType,
              text,
            },
          ],
        },
      };
    }

    return jsonRpcError(id, -32601, `Method not found: "${method}".`);
  } catch (err) {
    return jsonRpcError(
      id,
      -32603,
      err instanceof Error ? err.message : 'Internal MCP server error.',
    );
  }
}
