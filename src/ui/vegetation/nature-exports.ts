import type { Group } from 'three';
import { generateCapsuleCollidersFromGraph, type CapsuleCollider } from '../../core/botany/colliders';
import { resolveEffectiveTreeRecipe } from '../../core/botany/growth-simulation';
import { summarizePlantGraph, type PlantGraphSummary } from '../../core/botany/plant-graph';
import { buildAssetManifest } from '../../export/asset-manifest';
import { buildObjMtlBundleZip } from '../../export/asset-obj';
import { downloadFile } from '../../export/download';
import {
  adaptNaturePropToPlantGraph,
  adaptShrubRecipeToPlantGraph,
  adaptTreeRecipeToPlantGraph,
} from '../../generators/vegetation/plant-graph-adapters';
import type { AquaticRecipe } from '../../model/assets/aquatic';
import type { NaturePropRecipe } from '../../model/assets/nature-prop';
import { serializeCanonicalRecipe } from '../../model/assets/recipe-schema';
import type { ShrubRecipe } from '../../model/assets/shrub';
import type { TreeRecipe } from '../../model/assets/tree';
import { requireControl } from './lab-shared';

interface ExportableNatureAsset {
  group: Group;
  triangles: number;
  metadata: { dimensions: readonly [number, number, number] };
  setWind(time: number, strength: number, direction: number): void;
}

type ExportableNatureRecipe = TreeRecipe | ShrubRecipe | AquaticRecipe | NaturePropRecipe;

interface NatureExportOptions {
  prefix: 'tree' | 'shrub' | 'aquatic' | 'prop';
  title: string;
  getAsset: () => ExportableNatureAsset | undefined;
  getRecipe: () => ExportableNatureRecipe;
  beforeExport: () => void;
  onStatus: (message: string, isError?: boolean) => void;
}

function buildRecipePlantGraphMetadata(recipe: ExportableNatureRecipe): {
  summary?: PlantGraphSummary;
  capsules?: readonly CapsuleCollider[];
} {
  const graph =
    recipe.generatorId === 'deciduous-tree'
      ? adaptTreeRecipeToPlantGraph(resolveEffectiveTreeRecipe(recipe).effectiveRecipe)
      : recipe.generatorId === 'shrub'
        ? adaptShrubRecipeToPlantGraph(recipe)
        : recipe.generatorId === 'nature-prop'
          ? adaptNaturePropToPlantGraph(recipe)
          : undefined;
  if (!graph) return {};
  return {
    summary: summarizePlantGraph(graph),
    capsules: generateCapsuleCollidersFromGraph(graph),
  };
}

function resolveRecipeIdentity(recipe: ExportableNatureRecipe): {
  category: string;
  speciesId: string;
  style: string;
} {
  if (recipe.generatorId === 'deciduous-tree') {
    return {
      category: 'trees',
      speciesId: recipe.parameters.ornamental ?? recipe.parameters.species,
      style: recipe.style ?? 'faceted',
    };
  }
  if (recipe.generatorId === 'shrub') {
    return {
      category: 'shrubs',
      speciesId: recipe.parameters.type,
      style: recipe.style ?? 'stylized',
    };
  }
  if (recipe.generatorId === 'aquatic') {
    return {
      category: 'aquatic',
      speciesId: recipe.species,
      style: 'stylized',
    };
  }
  return {
    category: recipe.category,
    speciesId: recipe.parameters.variant,
    style: recipe.style,
  };
}

export function bindNatureExports(options: NatureExportOptions): void {
  const filename = `flora-gen-${options.prefix}`;

  bindExport(`${options.prefix}-obj`, async () => {
    const asset = options.getAsset();
    if (!asset) throw new Error('Gere um modelo antes de exportar.');
    asset.setWind(0, 0, 0);
    const recipe = options.getRecipe();
    const identity = resolveRecipeIdentity(recipe);
    const graphMeta = buildRecipePlantGraphMetadata(recipe);
    const manifest = buildAssetManifest(asset.group, {
      assetId: `${identity.category}-${identity.speciesId}`,
      category: identity.category,
      speciesId: identity.speciesId,
      seed: recipe.seed,
      style: identity.style,
      lod: recipe.lod,
      baseFilename: filename,
      formatExtension: 'obj',
      plantGraph: graphMeta.summary,
      capsules: graphMeta.capsules,
    });
    const zipBytes = buildObjMtlBundleZip(asset.group, filename, { manifest });
    downloadFile(zipBytes, 'application/zip', `${filename}-obj-mtl.zip`);
  }, 'OBJ + MTL');

  bindExport(`${options.prefix}-json`, async () => {
    downloadFile(serializeCanonicalRecipe(options.getRecipe()), 'application/json', `${filename}.json`);
  }, 'JSON');

  bindExport(`${options.prefix}-glb`, async () => {
    const asset = options.getAsset();
    if (!asset) throw new Error('Gere um modelo antes de exportar.');
    asset.setWind(0, 0, 0);
    const graphMeta = buildRecipePlantGraphMetadata(options.getRecipe());
    const { serializeGlb } = await import('../../export/asset-glb');
    downloadFile(
      await serializeGlb(asset.group, {
        colliders: graphMeta.capsules,
        optimization: { profile: 'game', dedup: true, prune: true, weld: false },
      }),
      'model/gltf-binary',
      `${filename}.glb`,
    );
  }, 'GLB');

  bindExport(`${options.prefix}-html`, async () => {
    const asset = options.getAsset();
    if (!asset) throw new Error('Gere um modelo antes de exportar.');
    asset.setWind(0, 0, 0);
    const { serializeAssetPresentation } = await import('../../export/asset-presentation');
    const html = await serializeAssetPresentation(asset.group, {
      title: options.title,
      triangles: asset.triangles,
      meshes: asset.group.children.length,
    });
    downloadFile(html, 'text/html;charset=utf-8', `${filename}.html`);
  }, 'HTML');

  function bindExport(id: string, exportFile: () => Promise<void>, format: string): void {
    const button = requireControl<HTMLButtonElement>(id);
    button.addEventListener('click', async () => {
      options.beforeExport();
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      options.onStatus(`Preparando exportação ${format}…`);
      try {
        await exportFile();
        options.onStatus(`Exportação ${format} concluída.`);
      } catch (error) {
        options.onStatus(error instanceof Error ? error.message : `Falha ao exportar ${format}.`, true);
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });
  }
}
