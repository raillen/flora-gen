/**
 * Pure Node.js headless 3D generation & export engine for Flora Gen.
 * Powers the REST API (/api/v1/*), MCP Server (/mcp & stdio), and CLI.
 *
 * Supports all 312 botanical species & detached produce across 11 categories in 5 engine-ready formats:
 * - glb (validated glTF 2.0 binary with embedded extras.floraGenColliders)
 * - obj (Wavefront OBJ)
 * - obj-mtl-zip (OBJ + MTL + FloraAssetManifest in deterministic PKZIP)
 * - multi-lod-zip (LOD 0 / 1 / 2 GLBs + manifest + canonical recipe + README in PKZIP)
 * - manifest (JSON metadata, dimensions, triangle count, collision capsules, canonical recipe)
 */

import * as THREE from 'three';
import { generateCapsuleCollidersFromGraph, generateFallbackCapsuleCollider, type CapsuleCollider } from '../core/botany/colliders';
import { resolveEffectiveTreeRecipe } from '../core/botany/growth-simulation';
import { summarizePlantGraph, type PlantGraphSummary } from '../core/botany/plant-graph';
import { serializeGlb } from '../export/asset-glb';
import { buildAssetManifest, serializeAssetManifest, type FloraAssetManifest, type ManifestLodMetrics } from '../export/asset-manifest';
import { buildObjMtlBundleZip, serializeAssetObject } from '../export/asset-obj';
import { buildTreeMultiLodBundleZip } from '../export/multi-lod-bundle';
import { createZipArchive, type ZipEntry } from '../export/zip';
import { createNaturePropAsset } from '../generators/props/nature-prop-mesh';
import { generateAquaticAsset } from '../generators/vegetation/aquatic-asset';
import { generateDeciduousTree } from '../generators/vegetation/deciduous-tree';
import { adaptTreeRecipeToPlantGraph } from '../generators/vegetation/plant-graph-adapters';
import { generateShrubAsset } from '../generators/vegetation/shrub-asset';
import { createAquaticRecipe, parseAquaticRecipe, type AquaticRecipe, type AquaticSpecies } from '../model/assets/aquatic';
import { isAssetLod, isRecord, isValidSeed, type AssetLod } from '../model/assets/contract';
import { createNaturePropRecipe, parseNaturePropRecipe } from '../model/assets/nature-prop';
import type { NaturePropRecipe, NaturePropStyle, NaturePropVariant } from '../model/assets/nature-prop-types';
import { serializeCanonicalRecipe } from '../model/assets/recipe-schema';
import {
  createBotanicalShrubRecipe,
  createBoxwoodRecipe,
  parseShrubRecipe,
  type ShrubRecipe,
  type ShrubStyle,
  type ShrubType,
} from '../model/assets/shrub';
import {
  createTreeRecipe,
  parseTreeRecipe,
  type OrnamentalPreset,
  type TreeRecipe,
  type TreeSpecies,
} from '../model/assets/tree';
import { findCuratedTreeRecipe } from '../model/assets/tree-showcase';
import {
  FLORA_EXPORT_FORMATS,
  isFloraApiCategory,
  isOrnamentalPresetId,
  isTreeSpeciesId,
  resolveCategoryForSpecies,
  type FloraApiCategory,
  type FloraExportFormat,
} from './flora-catalog';

export type AnyFloraRecipe = TreeRecipe | ShrubRecipe | AquaticRecipe | NaturePropRecipe;

export interface Generate3dRequest {
  readonly category: FloraApiCategory;
  readonly species: string;
  readonly presetId?: string;
  readonly seed: string;
  readonly style?: string;
  readonly lod: AssetLod;
  readonly format: FloraExportFormat;
  readonly filenameBase: string;
  readonly recipe: AnyFloraRecipe;
}

export interface Generated3dAssetOutput {
  readonly category: FloraApiCategory;
  readonly species: string;
  readonly seed: string;
  readonly style: string;
  readonly lod: AssetLod;
  readonly format: FloraExportFormat;
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
  readonly byteLength: number;
  readonly generationTimeMs: number;
  readonly manifest: FloraAssetManifest;
  readonly recipe: AnyFloraRecipe;
}

export interface Batch3dItemResult {
  readonly index: number;
  readonly category: FloraApiCategory;
  readonly species: string;
  readonly seed: string;
  readonly lod: AssetLod;
  readonly format: FloraExportFormat;
  readonly filename: string;
  readonly byteLength: number;
  readonly triangles: number;
}

export interface GeneratedBatchZipOutput {
  readonly filename: string;
  readonly mimeType: 'application/zip';
  readonly bytes: Uint8Array;
  readonly byteLength: number;
  readonly generationTimeMs: number;
  readonly items: readonly Batch3dItemResult[];
}

export const MAX_BATCH_ITEMS = 8;

/**
 * Minimal FileReader implementation for Three.js GLTFExporter r128 running inside Node.js.
 */
class NodeFileReader {
  result: ArrayBuffer | null = null;
  onloadend: (() => void) | null = null;

  readAsArrayBuffer(blob: Blob): void {
    void blob.arrayBuffer().then(result => {
      this.result = result;
      this.onloadend?.();
    });
  }
}

let glbEnvQueue: Promise<void> = Promise.resolve();

/**
 * Runs a GLB serialization task safely inside Node.js by serializing access to the
 * temporary global `window.FileReader` shim required by Three.js r128 GLTFExporter.
 */
export async function runInNodeGlbEnvironment<Result>(task: () => Promise<Result>): Promise<Result> {
  if (
    typeof globalThis.FileReader === 'function'
    && typeof globalThis.window !== 'undefined'
    && typeof globalThis.window.FileReader === 'function'
  ) {
    return task();
  }

  let releaseQueue!: () => void;
  const previous = glbEnvQueue;
  glbEnvQueue = new Promise<void>(resolve => {
    releaseQueue = resolve;
  });

  await previous;
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const previousWindow = (globalThis as Record<string, unknown>).window;
  const hadFileReader = Object.prototype.hasOwnProperty.call(globalThis, 'FileReader');
  const previousFileReader = (globalThis as Record<string, unknown>).FileReader;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: { FileReader: NodeFileReader },
  });
  Object.defineProperty(globalThis, 'FileReader', {
    configurable: true,
    writable: true,
    value: NodeFileReader,
  });

  try {
    return await task();
  } finally {
    if (hadWindow) {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        writable: true,
        value: previousWindow,
      });
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
    if (hadFileReader) {
      Object.defineProperty(globalThis, 'FileReader', {
        configurable: true,
        writable: true,
        value: previousFileReader,
      });
    } else {
      Reflect.deleteProperty(globalThis, 'FileReader');
    }
    releaseQueue();
  }
}

export function sanitizeFilenameBase(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-._]+|[-._]+$/g, '')
    .slice(0, 80);
  return cleaned.length > 0 ? cleaned : fallback;
}

function isExportFormat(value: unknown): value is FloraExportFormat {
  return typeof value === 'string' && (FLORA_EXPORT_FORMATS as readonly string[]).includes(value);
}

function normalizeTreeStyle(raw: unknown): 'faceted' | 'cartoon' {
  if (raw === 'cartoon') return 'cartoon';
  if (raw === undefined || raw === 'faceted' || raw === 'pbr' || raw === 'studio' || raw === 'realistic') {
    return 'faceted';
  }
  throw new Error(`Estilo de árvore inválido: "${String(raw)}". Use "faceted" (PBR Estúdio) ou "cartoon" (Cartoon Cozy).`);
}

function normalizeShrubOrPropStyle(raw: unknown): 'stylized' | 'cartoon' {
  if (raw === 'cartoon') return 'cartoon';
  if (raw === undefined || raw === 'stylized' || raw === 'pbr' || raw === 'studio' || raw === 'faceted' || raw === 'realistic') {
    return 'stylized';
  }
  throw new Error(`Estilo inválido: "${String(raw)}". Use "stylized" (PBR Estúdio) ou "cartoon" (Cartoon Cozy).`);
}

function createOrnamentalTreeBaseRecipe(ornamental: OrnamentalPreset, seed: string): TreeRecipe {
  const base = createTreeRecipe('oak', seed);
  return parseTreeRecipe({
    ...base,
    parameters: {
      ...base.parameters,
      ornamental,
      bloomStage: 'bloom',
      flowerModel: 'corolla',
      flowerDensity: 0.92,
      flowerScale: 1.08,
      leafDensity: 0.62,
      crownFill: 0.9,
      crownLobes: 6,
    },
  });
}

function parseFullRecipeInput(rawRecipe: Record<string, unknown>): {
  readonly category: FloraApiCategory;
  readonly species: string;
  readonly recipe: AnyFloraRecipe;
} {
  const generatorId = rawRecipe.generatorId;
  if (generatorId === 'deciduous-tree') {
    const parsed = parseTreeRecipe(rawRecipe);
    return {
      category: 'trees',
      species: parsed.parameters.ornamental ?? parsed.parameters.species,
      recipe: parsed,
    };
  }
  if (generatorId === 'shrub') {
    const parsed = parseShrubRecipe(rawRecipe);
    return {
      category: 'shrubs',
      species: parsed.generatorVersion === 2 && parsed.parameters.type === 'hedge' ? 'boxwood' : parsed.parameters.type,
      recipe: parsed,
    };
  }
  if (generatorId === 'aquatic') {
    const parsed = parseAquaticRecipe(rawRecipe);
    return {
      category: 'aquatic',
      species: parsed.species,
      recipe: parsed,
    };
  }
  if (generatorId === 'nature-prop') {
    const parsed = parseNaturePropRecipe(rawRecipe);
    return {
      category: parsed.category,
      species: parsed.parameters.variant,
      recipe: parsed,
    };
  }
  throw new Error(
    `recipe.generatorId inválido: "${String(generatorId)}". Esperado "deciduous-tree", "shrub", "aquatic" ou "nature-prop".`,
  );
}

function getRecipeStyle(recipe: AnyFloraRecipe): string {
  return recipe.generatorId === 'aquatic' ? 'realistic' : recipe.style;
}

function buildFallbackCapsuleForGroup(group: THREE.Object3D): CapsuleCollider {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) {
    return generateFallbackCapsuleCollider([-0.15, 0, -0.15], [0.15, 0.5, 0.15]);
  }
  return generateFallbackCapsuleCollider(
    [box.min.x, box.min.y, box.min.z],
    [box.max.x, box.max.y, box.max.z],
  );
}

/**
 * Validates and normalizes an untrusted JSON request payload into a canonical Generate3dRequest.
 */
export function parseGenerate3dRequest(input: unknown): Generate3dRequest {
  if (!isRecord(input)) {
    throw new Error('Corpo da requisição deve ser um objeto JSON.');
  }

  const formatRaw = input.format ?? 'glb';
  if (!isExportFormat(formatRaw)) {
    throw new Error(
      `Formato inválido: "${String(formatRaw)}". Formatos aceitos: ${FLORA_EXPORT_FORMATS.join(', ')}.`,
    );
  }

  const lodRaw = input.lod ?? 0;
  if (!isAssetLod(lodRaw)) {
    throw new Error(`LOD inválido: "${String(lodRaw)}". Use 0 (alto), 1 (balanceado) ou 2 (leve).`);
  }

  // Path 1: Full canonical recipe supplied directly
  if (isRecord(input.recipe)) {
    const parsed = parseFullRecipeInput(input.recipe);
    const seedOverride = typeof input.seed === 'string' && input.seed.trim().length > 0 ? input.seed.trim() : parsed.recipe.seed;
    if (!isValidSeed(seedOverride)) {
      throw new Error('Seed inválida: use entre 1 e 64 caracteres visíveis.');
    }
    const finalRecipe = {
      ...parsed.recipe,
      seed: seedOverride,
      lod: input.lod !== undefined ? lodRaw : parsed.recipe.lod,
    } as AnyFloraRecipe;

    const fallbackBase = `flora-gen-${parsed.species}-${finalRecipe.seed}`.toLowerCase();
    return {
      category: parsed.category,
      species: parsed.species,
      seed: finalRecipe.seed,
      style: getRecipeStyle(finalRecipe),
      lod: finalRecipe.lod,
      format: formatRaw,
      filenameBase: sanitizeFilenameBase(input.filename, sanitizeFilenameBase(fallbackBase, 'flora-gen-asset')),
      recipe: finalRecipe,
    };
  }

  // Path 2: Curated showcase preset shortcut
  if (typeof input.presetId === 'string' && input.presetId.trim().length > 0) {
    const preset = findCuratedTreeRecipe(input.presetId.trim());
    if (!preset) {
      throw new Error(
        `Receita pronta "${input.presetId}" não encontrada. Consulte GET /api/v1/presets.`,
      );
    }
    const presetRecipe = preset.buildRecipe();
    const seed = typeof input.seed === 'string' && input.seed.trim().length > 0
      ? input.seed.trim()
      : presetRecipe.seed;
    if (!isValidSeed(seed)) {
      throw new Error('Seed inválida: use entre 1 e 64 caracteres visíveis.');
    }
    const overrides = isRecord(input.parameters) ? input.parameters : {};
    const mergedTree = parseTreeRecipe({
      ...presetRecipe,
      seed,
      lod: lodRaw,
      ...(input.style !== undefined ? { style: normalizeTreeStyle(input.style) } : {}),
      parameters: {
        ...presetRecipe.parameters,
        ...overrides,
      },
    });
    const species = mergedTree.parameters.ornamental ?? mergedTree.parameters.species;
    return {
      category: 'trees',
      species,
      presetId: preset.id,
      seed: mergedTree.seed,
      style: mergedTree.style,
      lod: mergedTree.lod,
      format: formatRaw,
      filenameBase: sanitizeFilenameBase(input.filename, sanitizeFilenameBase(`flora-gen-${preset.id}`, 'flora-gen-preset')),
      recipe: mergedTree,
    };
  }

  // Path 3: Ergonomic category + species + optional parameter overrides
  const explicitCategory = input.category !== undefined ? input.category : undefined;
  if (explicitCategory !== undefined && !isFloraApiCategory(explicitCategory)) {
    throw new Error(`Categoria inválida: "${String(explicitCategory)}".`);
  }

  const speciesRaw = typeof input.species === 'string' && input.species.trim().length > 0
    ? input.species.trim()
    : explicitCategory === 'shrubs'
      ? 'azalea'
      : explicitCategory === 'aquatic'
        ? 'victoria'
        : explicitCategory === 'vines'
          ? 'english-ivy'
          : explicitCategory === 'flowers'
            ? 'sunflower'
            : explicitCategory === 'grasses'
              ? 'pampas'
              : explicitCategory === 'wild-flora'
                ? 'fern'
                : explicitCategory === 'vegetables'
                  ? 'tomato-plant'
                  : explicitCategory === 'fruits'
                    ? 'pomegranate'
                    : explicitCategory === 'herbs'
                      ? 'basil'
                      : explicitCategory === 'produce'
                        ? 'produce-apple'
                        : 'oak';

  const category = resolveCategoryForSpecies(speciesRaw, explicitCategory);
  const seed = typeof input.seed === 'string' && input.seed.trim().length > 0
    ? input.seed.trim()
    : `FG-${speciesRaw.toUpperCase()}-001`;
  if (!isValidSeed(seed)) {
    throw new Error('Seed inválida: use entre 1 e 64 caracteres visíveis.');
  }
  const paramOverrides = isRecord(input.parameters) ? input.parameters : {};

  let recipe: AnyFloraRecipe;
  if (category === 'trees') {
    const base = isOrnamentalPresetId(speciesRaw)
      ? createOrnamentalTreeBaseRecipe(speciesRaw, seed)
      : createTreeRecipe(speciesRaw as TreeSpecies, seed);
    const style = normalizeTreeStyle(input.style);
    recipe = parseTreeRecipe({
      ...base,
      style,
      lod: lodRaw,
      parameters: {
        ...base.parameters,
        ...paramOverrides,
        ...(isTreeSpeciesId(speciesRaw) ? { species: speciesRaw } : {}),
      },
    });
  } else if (category === 'shrubs') {
    const style: ShrubStyle = normalizeShrubOrPropStyle(input.style);
    const base = speciesRaw === 'boxwood'
      ? createBoxwoodRecipe(seed)
      : createBotanicalShrubRecipe(speciesRaw as ShrubType, seed, style);
    recipe = parseShrubRecipe({
      ...base,
      style,
      lod: lodRaw,
      parameters: {
        ...base.parameters,
        ...paramOverrides,
      },
    });
  } else if (category === 'aquatic') {
    const base = createAquaticRecipe(speciesRaw as AquaticSpecies, seed);
    recipe = parseAquaticRecipe({
      ...base,
      species: speciesRaw as AquaticSpecies,
      lod: lodRaw,
      parameters: {
        ...base.parameters,
        ...paramOverrides,
      },
    });
  } else {
    const style: NaturePropStyle = normalizeShrubOrPropStyle(input.style);
    const base = createNaturePropRecipe(speciesRaw as NaturePropVariant, seed, style);
    const topLevelPropOverrides: Record<string, unknown> = {};
    if (input.presentation !== undefined) topLevelPropOverrides.presentation = input.presentation;
    if (input.ripeness !== undefined) topLevelPropOverrides.ripeness = input.ripeness;
    if (input.subType !== undefined) topLevelPropOverrides.subType = input.subType;
    if (input.supportMode !== undefined) topLevelPropOverrides.supportMode = input.supportMode;
    recipe = parseNaturePropRecipe({
      ...base,
      style,
      lod: lodRaw,
      parameters: {
        ...base.parameters,
        ...paramOverrides,
        ...topLevelPropOverrides,
        variant: speciesRaw as NaturePropVariant,
      },
    });
  }

  return {
    category,
    species: speciesRaw,
    seed: recipe.seed,
    style: getRecipeStyle(recipe),
    lod: recipe.lod,
    format: formatRaw,
    filenameBase: sanitizeFilenameBase(input.filename, sanitizeFilenameBase(`flora-gen-${speciesRaw}`, 'flora-gen-asset')),
    recipe,
  };
}

interface BuiltHeadlessScene {
  readonly group: THREE.Group;
  readonly triangles: number;
  readonly capsules: readonly CapsuleCollider[];
  readonly plantGraph?: PlantGraphSummary;
  dispose(): void;
}

function buildHeadlessSceneForRecipe(recipe: AnyFloraRecipe): BuiltHeadlessScene {
  if (recipe.generatorId === 'deciduous-tree') {
    const { effectiveRecipe } = resolveEffectiveTreeRecipe(recipe);
    const graph = adaptTreeRecipeToPlantGraph(effectiveRecipe);
    const plantGraph = summarizePlantGraph(graph);
    const capsules = generateCapsuleCollidersFromGraph(graph);
    const built = generateDeciduousTree(recipe);
    built.setWind(0, 0, 0);
    return {
      group: built.group,
      triangles: Math.round(built.triangles),
      capsules,
      plantGraph,
      dispose: () => built.dispose(),
    };
  }

  if (recipe.generatorId === 'shrub') {
    const built = generateShrubAsset(recipe);
    built.setWind(0, 0, 0);
    const capsules = [buildFallbackCapsuleForGroup(built.group)];
    return {
      group: built.group,
      triangles: Math.round(built.triangles),
      capsules,
      dispose: () => built.dispose(),
    };
  }

  if (recipe.generatorId === 'aquatic') {
    const built = generateAquaticAsset(recipe);
    const capsules = [buildFallbackCapsuleForGroup(built.group)];
    return {
      group: built.group,
      triangles: Math.round(built.triangles),
      capsules,
      dispose: () => built.dispose(),
    };
  }

  const built = createNaturePropAsset(recipe);
  const capsules = [buildFallbackCapsuleForGroup(built.group)];
  return {
    group: built.group,
    triangles: Math.round(built.triangles),
    capsules,
    dispose: () => built.dispose(),
  };
}

async function buildGenericMultiLodZip(request: Generate3dRequest): Promise<{
  readonly zipBytes: Uint8Array;
  readonly manifest: FloraAssetManifest;
}> {
  const encoder = new TextEncoder();
  const lodLevels: readonly AssetLod[] = [0, 1, 2];
  const entries: ZipEntry[] = [];
  const lodMetrics: Partial<Record<AssetLod, ManifestLodMetrics>> = {};
  let lod0Manifest: FloraAssetManifest | null = null;

  for (const lod of lodLevels) {
    const lodRecipe = { ...request.recipe, lod } as AnyFloraRecipe;
    const built = buildHeadlessSceneForRecipe(lodRecipe);
    try {
      const glbBuffer = await runInNodeGlbEnvironment(() =>
        serializeGlb(built.group, { colliders: built.capsules }),
      );
      const manifest = buildAssetManifest(built.group, {
        assetId: `${request.category}-${request.species}`,
        category: request.category,
        speciesId: request.species,
        seed: request.seed,
        style: request.style ?? getRecipeStyle(request.recipe),
        lod,
        baseFilename: request.filenameBase,
        formatExtension: 'glb',
        capsules: built.capsules,
        ...(built.plantGraph ? { plantGraph: built.plantGraph } : {}),
      });
      lodMetrics[lod] = {
        triangles: manifest.geometry.triangles,
        meshes: manifest.geometry.meshCount,
      };
      if (lod === 0) lod0Manifest = manifest;
      entries.push({
        name: `${request.filenameBase}-lod${lod}.glb`,
        data: new Uint8Array(glbBuffer),
      });
    } finally {
      built.dispose();
    }
  }

  if (!lod0Manifest) {
    throw new Error('Falha interna ao montar manifesto Multi-LOD.');
  }

  const enrichedManifest: FloraAssetManifest = {
    ...lod0Manifest,
    lodFiles: lod0Manifest.lodFiles.map(entry => {
      const m = lodMetrics[entry.lod];
      return m ? { ...entry, triangles: m.triangles, meshes: m.meshes } : entry;
    }),
  };

  entries.push(
    {
      name: `${request.filenameBase}-manifest.json`,
      data: encoder.encode(serializeAssetManifest(enrichedManifest)),
    },
    {
      name: `${request.filenameBase}-recipe.json`,
      data: encoder.encode(serializeCanonicalRecipe(request.recipe)),
    },
  );

  return {
    zipBytes: createZipArchive(entries),
    manifest: enrichedManifest,
  };
}

/**
 * Generates a complete, validated 3D botanical asset in Node.js in the requested format.
 */
export async function generateFlora3dAsset(rawInput: unknown): Promise<Generated3dAssetOutput> {
  const startMs = performance.now();
  const request = parseGenerate3dRequest(rawInput);

  if (request.format === 'multi-lod-zip') {
    if (request.recipe.generatorId === 'deciduous-tree') {
      const bundle = await runInNodeGlbEnvironment(() =>
        buildTreeMultiLodBundleZip(request.recipe as TreeRecipe, {
          baseFilename: request.filenameBase,
        }),
      );
      return {
        category: request.category,
        species: request.species,
        seed: request.seed,
        style: request.recipe.style,
        lod: 0,
        format: 'multi-lod-zip',
        filename: bundle.filename,
        mimeType: 'application/zip',
        bytes: bundle.zipBytes,
        byteLength: bundle.zipBytes.byteLength,
        generationTimeMs: Math.round(performance.now() - startMs),
        manifest: bundle.manifest,
        recipe: request.recipe,
      };
    }

    const bundle = await buildGenericMultiLodZip(request);
    return {
      category: request.category,
      species: request.species,
      seed: request.seed,
      style: getRecipeStyle(request.recipe),
      lod: 0,
      format: 'multi-lod-zip',
      filename: `${request.filenameBase}-multi-lod.zip`,
      mimeType: 'application/zip',
      bytes: bundle.zipBytes,
      byteLength: bundle.zipBytes.byteLength,
      generationTimeMs: Math.round(performance.now() - startMs),
      manifest: bundle.manifest,
      recipe: request.recipe,
    };
  }

  const built = buildHeadlessSceneForRecipe(request.recipe);
  const encoder = new TextEncoder();

  try {
    const styleLabel = getRecipeStyle(request.recipe);
    const manifest = buildAssetManifest(built.group, {
      assetId: `${request.category}-${request.species}`,
      category: request.category,
      speciesId: request.species,
      seed: request.seed,
      style: styleLabel,
      lod: request.lod,
      baseFilename: request.filenameBase,
      formatExtension: request.format === 'obj' || request.format === 'obj-mtl-zip' ? 'obj' : 'glb',
      capsules: built.capsules,
      ...(built.plantGraph ? { plantGraph: built.plantGraph } : {}),
    });

    if (request.format === 'manifest') {
      const payload = JSON.stringify(
        {
          manifest,
          recipe: request.recipe,
        },
        null,
        2,
      );
      const bytes = encoder.encode(`${payload}\n`);
      return {
        category: request.category,
        species: request.species,
        seed: request.seed,
        style: styleLabel,
        lod: request.lod,
        format: 'manifest',
        filename: `${request.filenameBase}.manifest.json`,
        mimeType: 'application/json; charset=utf-8',
        bytes,
        byteLength: bytes.byteLength,
        generationTimeMs: Math.round(performance.now() - startMs),
        manifest,
        recipe: request.recipe,
      };
    }

    if (request.format === 'obj') {
      const objText = serializeAssetObject(built.group);
      const bytes = encoder.encode(objText);
      return {
        category: request.category,
        species: request.species,
        seed: request.seed,
        style: styleLabel,
        lod: request.lod,
        format: 'obj',
        filename: `${request.filenameBase}.obj`,
        mimeType: 'text/plain; charset=utf-8',
        bytes,
        byteLength: bytes.byteLength,
        generationTimeMs: Math.round(performance.now() - startMs),
        manifest,
        recipe: request.recipe,
      };
    }

    if (request.format === 'obj-mtl-zip') {
      const zipBytes = buildObjMtlBundleZip(built.group, request.filenameBase, {
        manifest,
        extraEntries: [
          {
            name: `${request.filenameBase}-recipe.json`,
            data: encoder.encode(serializeCanonicalRecipe(request.recipe)),
          },
        ],
      });
      return {
        category: request.category,
        species: request.species,
        seed: request.seed,
        style: styleLabel,
        lod: request.lod,
        format: 'obj-mtl-zip',
        filename: `${request.filenameBase}-obj-mtl.zip`,
        mimeType: 'application/zip',
        bytes: zipBytes,
        byteLength: zipBytes.byteLength,
        generationTimeMs: Math.round(performance.now() - startMs),
        manifest,
        recipe: request.recipe,
      };
    }

    // Default: validated GLB binary
    const glbBuffer = await runInNodeGlbEnvironment(() =>
      serializeGlb(built.group, { colliders: built.capsules }),
    );
    const bytes = new Uint8Array(glbBuffer);
    return {
      category: request.category,
      species: request.species,
      seed: request.seed,
      style: styleLabel,
      lod: request.lod,
      format: 'glb',
      filename: `${request.filenameBase}.glb`,
      mimeType: 'model/gltf-binary',
      bytes,
      byteLength: bytes.byteLength,
      generationTimeMs: Math.round(performance.now() - startMs),
      manifest,
      recipe: request.recipe,
    };
  } finally {
    built.dispose();
  }
}

/**
 * Generates up to 8 botanical 3D models (different species, seeds, or LODs) and packs
 * them with a unified batch manifest into a single deterministic ZIP archive.
 */
export async function generateFlora3dBatchZip(rawInput: unknown): Promise<GeneratedBatchZipOutput> {
  const startMs = performance.now();
  if (!isRecord(rawInput) || !Array.isArray(rawInput.items) || rawInput.items.length === 0) {
    throw new Error('Informe "items" com 1 a 8 modelos para gerar o pacote em lote.');
  }
  if (rawInput.items.length > MAX_BATCH_ITEMS) {
    throw new Error(`Limite de ${MAX_BATCH_ITEMS} modelos por requisição em lote.`);
  }

  const bundleBase = sanitizeFilenameBase(rawInput.filename, 'flora-gen-batch-pack');
  const encoder = new TextEncoder();
  const entries: ZipEntry[] = [];
  const usedNames = new Set<string>();
  const summaries: Batch3dItemResult[] = [];

  for (let index = 0; index < rawInput.items.length; index++) {
    const rawItem = rawInput.items[index];
    const generated = await generateFlora3dAsset(rawItem);
    let entryName = generated.filename;
    if (usedNames.has(entryName)) {
      const dot = entryName.lastIndexOf('.');
      const stem = dot > 0 ? entryName.slice(0, dot) : entryName;
      const ext = dot > 0 ? entryName.slice(dot) : '';
      entryName = `${stem}-${index + 1}${ext}`;
    }
    usedNames.add(entryName);

    entries.push({ name: entryName, data: generated.bytes });
    if (generated.format === 'glb' || generated.format === 'obj') {
      entries.push({
        name: `${entryName}.manifest.json`,
        data: encoder.encode(serializeAssetManifest(generated.manifest)),
      });
    }

    summaries.push({
      index,
      category: generated.category,
      species: generated.species,
      seed: generated.seed,
      lod: generated.lod,
      format: generated.format,
      filename: entryName,
      byteLength: generated.byteLength,
      triangles: generated.manifest.geometry.triangles,
    });
  }

  entries.push({
    name: 'batch-manifest.json',
    data: encoder.encode(
      `${JSON.stringify(
        {
          schema: 'flora-gen-batch-manifest',
          schemaVersion: 1,
          itemCount: summaries.length,
          items: summaries,
        },
        null,
        2,
      )}\n`,
    ),
  });

  const zipBytes = createZipArchive(entries);
  return {
    filename: `${bundleBase}.zip`,
    mimeType: 'application/zip',
    bytes: zipBytes,
    byteLength: zipBytes.byteLength,
    generationTimeMs: Math.round(performance.now() - startMs),
    items: summaries,
  };
}
