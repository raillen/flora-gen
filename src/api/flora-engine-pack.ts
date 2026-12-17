/**
 * Headless 3D Engine Pack generator for Flora Gen (Godot 4, Unity, Unreal Engine 5).
 * Produces ready-to-import PKZIP archives containing GLB binaries (single-LOD or Multi-LOD 0/1/2),
 * canonical recipe JSON, FloraAssetManifest, and engine-native sidecar files (.tscn, .meta/C#, UE5 Python).
 */

import {
  buildEngineSidecarFiles,
  ENGINE_PRESET_CATALOG,
  ENGINE_PRESET_IDS,
  getEnginePresetDescriptor,
  isEnginePresetId,
  resolveEngineAssetDir,
  type EnginePresetDescriptor,
  type EnginePresetId,
} from '../export/engine-presets';
import { serializeAssetManifest, type FloraAssetManifest } from '../export/asset-manifest';
import { createZipArchive, type ZipEntry } from '../export/zip';
import { isRecord, type AssetLod } from '../model/assets/contract';
import { serializeCanonicalRecipe } from '../model/assets/recipe-schema';
import {
  generateFlora3dAsset,
  parseGenerate3dRequest,
  sanitizeFilenameBase,
} from './flora-engine';

export { ENGINE_PRESET_CATALOG, ENGINE_PRESET_IDS, isEnginePresetId };
export type { EnginePresetDescriptor, EnginePresetId };

export interface GeneratedEnginePackOutput {
  readonly engine: EnginePresetId;
  readonly engineLabel: string;
  readonly category: string;
  readonly species: string;
  readonly seed: string;
  readonly style: string;
  readonly includeMultiLod: boolean;
  readonly lods: readonly AssetLod[];
  readonly trianglesLod0: number;
  readonly colliderCount: number;
  readonly filename: string;
  readonly mimeType: 'application/zip';
  readonly bytes: Uint8Array;
  readonly byteLength: number;
  readonly generationTimeMs: number;
  readonly entryNames: readonly string[];
  readonly manifest: FloraAssetManifest;
}

export function listEnginePresetsCatalog(): {
  readonly version: string;
  readonly engines: readonly EnginePresetDescriptor[];
} {
  return {
    version: '1.8.0',
    engines: ENGINE_PRESET_CATALOG,
  };
}

export async function generateFloraEnginePackZip(rawInput: unknown): Promise<GeneratedEnginePackOutput> {
  const startedAt = Date.now();
  if (!isRecord(rawInput)) {
    throw new Error('Corpo JSON inválido para geração de pacote de engine.');
  }

  const engineRaw = rawInput.engine ?? 'godot4';
  if (!isEnginePresetId(engineRaw)) {
    throw new Error(
      `Engine inválida: "${String(engineRaw)}". Use uma das opções: ${ENGINE_PRESET_IDS.join(', ')}.`,
    );
  }
  const engine: EnginePresetId = engineRaw;
  const descriptor = getEnginePresetDescriptor(engine);

  // Parse and normalize the species/recipe first using the standard 3D validator
  const normalizedReq = parseGenerate3dRequest({
    ...rawInput,
    format: 'glb',
  });

  const includeMultiLod =
    typeof rawInput.includeMultiLod === 'boolean'
      ? rawInput.includeMultiLod
      : normalizedReq.category === 'trees';

  const lodList: readonly AssetLod[] = includeMultiLod ? [0, 1, 2] : [normalizedReq.lod];
  const baseFilename = sanitizeFilenameBase(
    rawInput.filename ?? `${normalizedReq.filenameBase}-${engine}`,
    `flora-${normalizedReq.species}-${engine}`,
  );
  const assetDir = resolveEngineAssetDir(engine, baseFilename);
  const encoder = new TextEncoder();

  const zipEntries: ZipEntry[] = [];
  const lodFileMetas: { readonly lod: AssetLod; readonly filename: string; readonly triangles: number }[] = [];
  let primaryManifest: FloraAssetManifest | null = null;
  let primaryRecipe = normalizedReq.recipe;

  for (const lod of lodList) {
    const generated = await generateFlora3dAsset({
      ...rawInput,
      category: normalizedReq.category,
      species: normalizedReq.species,
      presetId: normalizedReq.presetId,
      seed: normalizedReq.seed,
      style: normalizedReq.style,
      lod,
      format: 'glb',
    });

    const glbName = `${baseFilename}-lod${lod}.glb`;
    zipEntries.push({
      name: `${assetDir}/${glbName}`,
      data: generated.bytes,
    });
    lodFileMetas.push({
      lod,
      filename: glbName,
      triangles: generated.manifest.geometry.triangles,
    });

    if (!primaryManifest) {
      primaryManifest = generated.manifest;
      primaryRecipe = generated.recipe;
    }
  }

  if (!primaryManifest) {
    throw new Error('Falha interna ao montar manifesto do pacote de engine.');
  }

  const sidecars = buildEngineSidecarFiles({
    engine,
    baseFilename,
    species: normalizedReq.species,
    category: normalizedReq.category,
    seed: normalizedReq.seed,
    style: normalizedReq.style ?? 'stylized',
    lodFiles: lodFileMetas,
    manifest: primaryManifest,
    capsules: primaryManifest.collision.capsules,
  });

  for (const file of sidecars) {
    zipEntries.push({
      name: file.path,
      data: encoder.encode(file.content),
    });
  }

  zipEntries.push({
    name: `${assetDir}/${baseFilename}-manifest.json`,
    data: encoder.encode(serializeAssetManifest(primaryManifest)),
  });
  zipEntries.push({
    name: `${assetDir}/${baseFilename}-recipe.json`,
    data: encoder.encode(serializeCanonicalRecipe(primaryRecipe)),
  });

  const zipBytes = createZipArchive(zipEntries);

  return {
    engine,
    engineLabel: descriptor.label,
    category: normalizedReq.category,
    species: normalizedReq.species,
    seed: normalizedReq.seed,
    style: normalizedReq.style ?? 'stylized',
    includeMultiLod,
    lods: lodList,
    trianglesLod0: lodFileMetas[0]?.triangles ?? 0,
    colliderCount: primaryManifest.collision.capsules.length,
    filename: `${baseFilename}.zip`,
    mimeType: 'application/zip',
    bytes: zipBytes,
    byteLength: zipBytes.byteLength,
    generationTimeMs: Date.now() - startedAt,
    entryNames: zipEntries.map(e => e.name),
    manifest: primaryManifest,
  };
}
