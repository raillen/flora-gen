/**
 * Batch Multi-LOD tree export bundler (LOD 0 / LOD 1 / LOD 2 + manifest + colliders + canonical recipe).
 * Packs all game-engine-ready assets into a single deterministic PKZIP archive.
 */

import * as Three from 'three';
import { generateCapsuleCollidersFromGraph } from '../core/botany/colliders';
import { resolveEffectiveTreeRecipe } from '../core/botany/growth-simulation';
import { summarizePlantGraph } from '../core/botany/plant-graph';
import { generateDeciduousTree } from '../generators/vegetation/deciduous-tree';
import type { VegetationTextureFactory } from '../generators/vegetation/deciduous-tree';
import { adaptTreeRecipeToPlantGraph } from '../generators/vegetation/plant-graph-adapters';
import type { AssetLod } from '../model/assets/contract';
import { serializeCanonicalRecipe } from '../model/assets/recipe-schema';
import { parseTreeRecipe } from '../model/assets/tree';
import type { TreeRecipe } from '../model/assets/tree';
import { serializeGlb } from './asset-glb';
import {
  buildAssetManifest,
  serializeAssetManifest,
  type FloraAssetManifest,
  type ManifestLodMetrics,
} from './asset-manifest';
import { createZipArchive, type ZipEntry } from './zip';

const EXPORT_LOD_LEVELS: readonly AssetLod[] = [0, 1, 2];

export interface BuildMultiLodBundleOptions {
  readonly baseFilename?: string;
  readonly textureFactory?: VegetationTextureFactory;
  readonly onMeshGroupCreated?: (group: Three.Group, lod: AssetLod) => void;
  readonly onProgress?: (lod: AssetLod) => void;
}

export interface MultiLodBundleResult {
  readonly zipBytes: Uint8Array;
  readonly filename: string;
  readonly baseFilename: string;
  readonly lodTriangles: readonly [number, number, number];
  readonly lodMeshes: readonly [number, number, number];
  readonly capsuleCount: number;
  readonly entryNames: readonly string[];
  readonly manifest: FloraAssetManifest;
}

function buildIntegrationReadme(
  baseFilename: string,
  recipe: TreeRecipe,
  lodTriangles: readonly [number, number, number],
  capsuleCount: number,
): string {
  const speciesSlug = recipe.parameters.ornamental ?? recipe.parameters.species;
  const lines = [
    'FLORA GEN — PACOTE MULTI-LOD 0 / 1 / 2',
    '========================================',
    '',
    `Espécie: ${speciesSlug}`,
    `Estilo: ${recipe.style}`,
    `Seed: ${recipe.seed}`,
    `Condição ambiental: ${recipe.parameters.condition ?? 'none'}`,
    `Idade simulada: ${recipe.parameters.growthYears ? `${recipe.parameters.growthYears} anos` : recipe.parameters.age}`,
    '',
    'CONTEÚDO DO PACOTE',
    '------------------',
    `- ${baseFilename}-lod0.glb  (${lodTriangles[0]} triângulos · primeiro plano / herói)`,
    `- ${baseFilename}-lod1.glb  (${lodTriangles[1]} triângulos · média distância)`,
    `- ${baseFilename}-lod2.glb  (${lodTriangles[2]} triângulos · longa distância)`,
    `- ${baseFilename}-manifest.json  (bounds, pivô, thresholds de LOD, PlantGraph e ${capsuleCount} cápsulas de colisão)`,
    `- ${baseFilename}-recipe.json    (receita canônica v2 reimportável no Flora Gen)`,
    '',
    'GUIA RÁPIDO DE INTEGRAÇÃO',
    '-------------------------',
    '• Unity (LODGroup): importe os três .glb, atribua LOD 0 (45%), LOD 1 (18%) e LOD 2 (5%)',
    '  e crie CapsuleColliders usando manifest.collision.capsules (ou extras.floraGenColliders no nó raiz).',
    '• Godot 4: arraste os .glb para um Node3D, configure visibility_range_begin/end por LOD',
    '  e gere CollisionShape3D (CapsuleShape3D) a partir do manifesto JSON.',
    '• Unreal Engine 5: importe LOD0 como StaticMesh e associe LOD1/LOD2 em LOD Settings.',
    '• Three.js: use THREE.LOD() com os três arquivos .glb e leia root.userData.floraGenColliders.',
    '',
  ];
  return `${lines.join('\n')}\n`;
}

/**
 * Generates LOD 0, LOD 1, and LOD 2 GLB binaries for a tree recipe, attaches
 * deterministic capsule colliders (`extras.floraGenColliders`), emits a unified
 * FloraAssetManifest and canonical recipe JSON, and packs them into a single ZIP.
 */
export async function buildTreeMultiLodBundleZip(
  recipe: TreeRecipe,
  options: BuildMultiLodBundleOptions = {},
): Promise<MultiLodBundleResult> {
  const validated = parseTreeRecipe(recipe);
  const speciesSlug = validated.parameters.ornamental ?? validated.parameters.species;
  const baseFilename = options.baseFilename ?? `flora-gen-${speciesSlug}`;

  const { effectiveRecipe } = resolveEffectiveTreeRecipe(validated);
  const plantGraph = adaptTreeRecipeToPlantGraph(effectiveRecipe);
  const plantGraphSummary = summarizePlantGraph(plantGraph);
  const capsules = generateCapsuleCollidersFromGraph(plantGraph);

  const encoder = new TextEncoder();
  const glbEntries: ZipEntry[] = [];
  const lodMetrics: Partial<Record<AssetLod, ManifestLodMetrics>> = {};
  const triCounts: [number, number, number] = [0, 0, 0];
  const meshCounts: [number, number, number] = [0, 0, 0];
  let lod0Manifest: FloraAssetManifest | null = null;

  for (const lod of EXPORT_LOD_LEVELS) {
    options.onProgress?.(lod);
    const lodRecipe = parseTreeRecipe({ ...validated, lod });
    const generated = generateDeciduousTree(lodRecipe, options.textureFactory);
    try {
      options.onMeshGroupCreated?.(generated.group, lod);
      generated.setWind(0, 0, 0);

      const glbBuffer = await serializeGlb(generated.group, { colliders: capsules });
      const triangles = Math.round(generated.triangles);
      let meshes = 0;
      generated.group.traverse(node => {
        if (node instanceof Three.Mesh) meshes += 1;
      });
      triCounts[lod] = triangles;
      meshCounts[lod] = meshes;
      lodMetrics[lod] = { triangles, meshes };

      glbEntries.push({
        name: `${baseFilename}-lod${lod}.glb`,
        data: new Uint8Array(glbBuffer),
      });

      if (lod === 0) {
        lod0Manifest = buildAssetManifest(generated.group, {
          assetId: `tree-${speciesSlug}`,
          category: 'trees',
          speciesId: speciesSlug,
          seed: validated.seed,
          style: validated.style,
          lod: 0,
          baseFilename,
          formatExtension: 'glb',
          plantGraph: plantGraphSummary,
          capsules,
        });
      }
    } finally {
      generated.dispose();
    }
  }

  if (!lod0Manifest) {
    throw new Error('Falha interna ao montar o manifesto Multi-LOD.');
  }

  const enrichedManifest: FloraAssetManifest = {
    ...lod0Manifest,
    lodFiles: lod0Manifest.lodFiles.map(entry => {
      const measured = lodMetrics[entry.lod];
      return measured
        ? { ...entry, triangles: measured.triangles, meshes: measured.meshes }
        : entry;
    }),
  };

  const entries: ZipEntry[] = [
    ...glbEntries,
    {
      name: `${baseFilename}-manifest.json`,
      data: encoder.encode(serializeAssetManifest(enrichedManifest)),
    },
    {
      name: `${baseFilename}-recipe.json`,
      data: encoder.encode(serializeCanonicalRecipe(validated)),
    },
    {
      name: 'README-INTEGRATION.txt',
      data: encoder.encode(buildIntegrationReadme(baseFilename, validated, triCounts, capsules.length)),
    },
  ];

  const zipBytes = createZipArchive(entries);

  return {
    zipBytes,
    filename: `${baseFilename}-multi-lod.zip`,
    baseFilename,
    lodTriangles: triCounts,
    lodMeshes: meshCounts,
    capsuleCount: capsules.length,
    entryNames: entries.map(entry => entry.name),
    manifest: enrichedManifest,
  };
}
