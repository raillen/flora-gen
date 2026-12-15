/**
 * Pure Node.js headless 3D Biome ("Montar Mapa") generation engine for Flora Gen.
 * Builds complete multi-species botanical scenes (Flower Garden, Vegetable Farm,
 * Fruit Orchard, Mixed Forest, or custom MapCompositionRecipe) with procedural terrain,
 * environmental conditions, tree growth simulation, and world-space physics colliders.
 */

import * as THREE from 'three';
import { serializeGlb } from '../export/asset-glb';
import { buildAssetManifest, type FloraAssetManifest } from '../export/asset-manifest';
import { buildObjMtlBundleZip, serializeAssetObject } from '../export/asset-obj';
import { validateGlbBuffer } from '../export/glb-validator';
import {
  BIOME_PRESET_META,
  MAP_PALETTE_CATEGORIES,
  MAP_PALETTE_ITEMS,
  biomePresets,
  createMapCompositionRecipe,
  generateBiomePlacements,
  groundThemes,
  mapStyles,
  parseMapCompositionRecipe,
  type BiomePresetId,
  type GroundTheme,
  type MapCompositionRecipe,
  type MapStyle,
} from '../model/assets/biome-composer';
import { isAssetLod, isOption, isRecord, isValidSeed, type AssetLod } from '../model/assets/contract';
import { environmentalConditions, type EnvironmentalCondition } from '../model/assets/tree';
import { createMapScene } from '../rendering/vegetation/map-scene';
import { runInNodeGlbEnvironment, sanitizeFilenameBase } from './flora-engine';

export const FLORA_BIOME_EXPORT_FORMATS = ['glb', 'obj', 'obj-mtl-zip', 'manifest'] as const;
export type FloraBiomeExportFormat = typeof FLORA_BIOME_EXPORT_FORMATS[number];

export const MAX_HEADLESS_BIOME_PLACEMENTS = 24;

export interface GeneratedBiome3dOutput {
  readonly preset: BiomePresetId;
  readonly seed: string;
  readonly style: MapStyle;
  readonly lod: AssetLod;
  readonly format: FloraBiomeExportFormat;
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
  readonly byteLength: number;
  readonly plantCount: number;
  readonly triangles: number;
  readonly meshes: number;
  readonly colliderCount: number;
  readonly generationTimeMs: number;
  readonly manifest: FloraAssetManifest;
  readonly recipe: MapCompositionRecipe;
}

function isBiomeExportFormat(value: unknown): value is FloraBiomeExportFormat {
  return typeof value === 'string' && (FLORA_BIOME_EXPORT_FORMATS as readonly string[]).includes(value);
}

/**
 * Strips `DataTexture` maps from materials in place before Node.js GLTFExporter runs
 * (since Three.js r128 GLTFExporter requires browser HTMLCanvasElement to serialize DataTextures),
 * preserving all vertex colors, material tints, and PBR roughness/metalness values.
 */
function stripDataTexturesForNodeGlb(root: THREE.Object3D): void {
  const seen = new Set<THREE.Material>();
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of materials) {
      if (!mat || seen.has(mat)) continue;
      seen.add(mat);
      const std = mat as THREE.MeshStandardMaterial;
      if (std.map instanceof THREE.DataTexture) std.map = null;
      if (std.normalMap instanceof THREE.DataTexture) std.normalMap = null;
      if (std.roughnessMap instanceof THREE.DataTexture) std.roughnessMap = null;
      if (std.aoMap instanceof THREE.DataTexture) std.aoMap = null;
      if (std.alphaMap instanceof THREE.DataTexture) std.alphaMap = null;
      if (std.bumpMap instanceof THREE.DataTexture) std.bumpMap = null;
      std.needsUpdate = true;
    }
  });
}

/**
 * Returns metadata for all 4 curated botanical biomes, terrain themes, styles,
 * environmental conditions, and supported export formats.
 */
export function listBiomesCatalog() {
  return {
    formats: FLORA_BIOME_EXPORT_FORMATS,
    maxPlacements: MAX_HEADLESS_BIOME_PLACEMENTS,
    styles: mapStyles,
    groundThemes,
    environmentalConditions,
    paletteCategories: MAP_PALETTE_CATEGORIES.map(([id, label]) => ({ id, label })),
    paletteCount: MAP_PALETTE_ITEMS.length,
    presets: biomePresets.map(id => {
      const meta = BIOME_PRESET_META[id];
      return {
        id: meta.id,
        name: meta.name,
        shortName: meta.shortName,
        subtitle: meta.subtitle,
        defaultGround: meta.defaultGround,
        defaultRadius: meta.defaultRadius,
        seedPrefix: meta.seedPrefix,
        accentColors: meta.accentColors,
      };
    }),
  };
}

function parseBiomeRequest(rawInput: unknown): {
  readonly recipe: MapCompositionRecipe;
  readonly format: FloraBiomeExportFormat;
  readonly filenameBase: string;
} {
  if (!isRecord(rawInput)) {
    throw new Error('Corpo da requisição de bioma deve ser um objeto JSON.');
  }

  const formatRaw = rawInput.format ?? 'glb';
  if (!isBiomeExportFormat(formatRaw)) {
    throw new Error(
      `Formato de bioma inválido: "${String(formatRaw)}". Use: ${FLORA_BIOME_EXPORT_FORMATS.join(', ')}.`,
    );
  }

  let recipe: MapCompositionRecipe;

  if (isRecord(rawInput.recipe)) {
    recipe = parseMapCompositionRecipe(rawInput.recipe);
  } else {
    const presetRaw = rawInput.preset ?? 'mixed-forest';
    if (!isOption(presetRaw, biomePresets)) {
      throw new Error(`Bioma inválido: "${String(presetRaw)}". Use: ${biomePresets.join(', ')}.`);
    }

    const styleRaw = rawInput.style ?? 'stylized';
    if (!isOption(styleRaw, mapStyles)) {
      throw new Error(`Estilo de mapa inválido: "${String(styleRaw)}". Use: ${mapStyles.join(', ')}.`);
    }

    const lodRaw = rawInput.lod ?? 2;
    if (!isAssetLod(lodRaw)) {
      throw new Error(`LOD inválido: "${String(lodRaw)}". Use 0, 1 ou 2.`);
    }

    const seedRaw =
      typeof rawInput.seed === 'string' && rawInput.seed.trim().length > 0
        ? rawInput.seed.trim()
        : undefined;
    if (seedRaw !== undefined && !isValidSeed(seedRaw)) {
      throw new Error('Seed inválida: use entre 1 e 64 caracteres visíveis.');
    }

    const density =
      typeof rawInput.density === 'number' && Number.isFinite(rawInput.density)
        ? Math.max(0.25, Math.min(1, rawInput.density))
        : 0.65;

    const plotRadius =
      typeof rawInput.plotRadius === 'number' && Number.isFinite(rawInput.plotRadius)
        ? Math.max(3, Math.min(14, rawInput.plotRadius))
        : undefined;

    const baseRecipe = createMapCompositionRecipe(presetRaw, seedRaw, styleRaw);
    const resolvedRadius = plotRadius ?? baseRecipe.plotRadius;
    const placements = generateBiomePlacements(presetRaw, baseRecipe.seed, resolvedRadius, density);

    const groundTheme: GroundTheme = isOption(rawInput.groundTheme, groundThemes)
      ? rawInput.groundTheme
      : baseRecipe.groundTheme;

    const conditionRaw = rawInput.environmentCondition ?? 'none';
    if (!isOption(conditionRaw, environmentalConditions)) {
      throw new Error(
        `Condição ambiental inválida: "${String(conditionRaw)}". Use: ${environmentalConditions.join(', ')}.`,
      );
    }
    const environmentCondition: EnvironmentalCondition = conditionRaw;

    const forestAgeYears =
      typeof rawInput.forestAgeYears === 'number' && Number.isFinite(rawInput.forestAgeYears)
        ? Math.max(0, Math.min(120, Math.round(rawInput.forestAgeYears)))
        : 0;

    recipe = {
      ...baseRecipe,
      lod: lodRaw,
      density,
      plotRadius: resolvedRadius,
      selectedId: placements[0]?.id ?? 0,
      placements,
      showGround: typeof rawInput.showGround === 'boolean' ? rawInput.showGround : true,
      groundTheme,
      environmentCondition,
      forestAgeYears,
    };
  }

  if (recipe.placements.length > MAX_HEADLESS_BIOME_PLACEMENTS) {
    if (isRecord(rawInput.recipe)) {
      throw new Error(
        `Bioma excede o limite de ${MAX_HEADLESS_BIOME_PLACEMENTS} plantas para geração headless (${recipe.placements.length}).`,
      );
    }
    recipe = {
      ...recipe,
      placements: recipe.placements.slice(0, MAX_HEADLESS_BIOME_PLACEMENTS),
    };
  }

  const fallbackBase = `flora-biome-${recipe.preset}-${recipe.seed}`.toLowerCase();
  const filenameBase = sanitizeFilenameBase(
    rawInput.filename,
    sanitizeFilenameBase(fallbackBase, 'flora-biome'),
  );

  return { recipe, format: formatRaw, filenameBase };
}

/**
 * Resolves a preset/parameter payload or custom MapCompositionRecipe for short URL sharing.
 */
export function resolveBiomeRecipeForShare(rawInput: unknown): MapCompositionRecipe {
  return parseBiomeRequest(rawInput).recipe;
}

/**
 * Generates a complete headless 3D botanical biome ("Montar Mapa") in Node.js
 * with world-space capsule colliders and optional procedural terrain.
 */
export async function generateFloraBiome3d(rawInput: unknown): Promise<GeneratedBiome3dOutput> {
  const startMs = performance.now();
  const { recipe, format, filenameBase } = parseBiomeRequest(rawInput);

  const mapScene = createMapScene();
  const encoder = new TextEncoder();

  try {
    const stats = mapScene.sync(recipe);
    const colliders = mapScene.getSceneColliders();
    mapScene.root.updateMatrixWorld(true);

    const manifest = buildAssetManifest(mapScene.root, {
      assetId: `biome-${recipe.preset}`,
      category: 'composer',
      speciesId: recipe.preset,
      seed: recipe.seed,
      style: recipe.style,
      lod: recipe.lod,
      baseFilename: filenameBase,
      formatExtension: format === 'obj' || format === 'obj-mtl-zip' ? 'obj' : 'glb',
      capsules: colliders,
    });

    if (format === 'manifest') {
      const payload = JSON.stringify(
        {
          manifest,
          recipe,
          stats,
        },
        null,
        2,
      );
      const bytes = encoder.encode(`${payload}\n`);
      return {
        preset: recipe.preset,
        seed: recipe.seed,
        style: recipe.style,
        lod: recipe.lod,
        format: 'manifest',
        filename: `${filenameBase}.manifest.json`,
        mimeType: 'application/json; charset=utf-8',
        bytes,
        byteLength: bytes.byteLength,
        plantCount: stats.plants,
        triangles: stats.triangles,
        meshes: stats.meshes,
        colliderCount: colliders.length,
        generationTimeMs: Math.round(performance.now() - startMs),
        manifest,
        recipe,
      };
    }

    if (format === 'obj') {
      const objText = serializeAssetObject(mapScene.root);
      const bytes = encoder.encode(objText);
      return {
        preset: recipe.preset,
        seed: recipe.seed,
        style: recipe.style,
        lod: recipe.lod,
        format: 'obj',
        filename: `${filenameBase}.obj`,
        mimeType: 'text/plain; charset=utf-8',
        bytes,
        byteLength: bytes.byteLength,
        plantCount: stats.plants,
        triangles: stats.triangles,
        meshes: stats.meshes,
        colliderCount: colliders.length,
        generationTimeMs: Math.round(performance.now() - startMs),
        manifest,
        recipe,
      };
    }

    if (format === 'obj-mtl-zip') {
      const zipBytes = buildObjMtlBundleZip(mapScene.root, filenameBase, {
        manifest,
      });
      return {
        preset: recipe.preset,
        seed: recipe.seed,
        style: recipe.style,
        lod: recipe.lod,
        format: 'obj-mtl-zip',
        filename: `${filenameBase}-obj-mtl.zip`,
        mimeType: 'application/zip',
        bytes: zipBytes,
        byteLength: zipBytes.byteLength,
        plantCount: stats.plants,
        triangles: stats.triangles,
        meshes: stats.meshes,
        colliderCount: colliders.length,
        generationTimeMs: Math.round(performance.now() - startMs),
        manifest,
        recipe,
      };
    }

    // Default: validated GLB 2.0 with world-space extras.floraGenColliders
    stripDataTexturesForNodeGlb(mapScene.root);
    const glbBuffer = await runInNodeGlbEnvironment(() =>
      serializeGlb(mapScene.root, { colliders }),
    );
    const glbBytes = new Uint8Array(glbBuffer);
    const report = validateGlbBuffer(glbBuffer);
    if (!report.valid) {
      throw new Error(`Validação GLB do bioma falhou: ${report.errors.join('; ')}`);
    }

    return {
      preset: recipe.preset,
      seed: recipe.seed,
      style: recipe.style,
      lod: recipe.lod,
      format: 'glb',
      filename: `${filenameBase}.glb`,
      mimeType: 'model/gltf-binary',
      bytes: glbBytes,
      byteLength: glbBytes.byteLength,
      plantCount: stats.plants,
      triangles: stats.triangles,
      meshes: stats.meshes,
      colliderCount: colliders.length,
      generationTimeMs: Math.round(performance.now() - startMs),
      manifest,
      recipe,
    };
  } finally {
    mapScene.dispose();
  }
}
