import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { planOrganBatchesForLod } from '../src/core/botany/organ-instancing';
import { summarizePlantGraph, validatePlantGraph } from '../src/core/botany/plant-graph';
import {
  formatBenchmarkMarkdown,
  runMultiScenarioBenchmark,
} from '../src/core/telemetry/benchmark-runner';
import { buildAssetManifest, serializeAssetManifest } from '../src/export/asset-manifest';
import {
  buildObjMtlBundleZip,
  serializeAssetObjectWithMaterials,
} from '../src/export/asset-obj';
import { createNaturePropAsset } from '../src/generators/props/nature-prop-mesh';
import { generateDeciduousTree } from '../src/generators/vegetation/deciduous-tree';
import { buildInstancedOrgansFromGraph } from '../src/generators/vegetation/organ-instancer';
import {
  adaptNaturePropToPlantGraph,
  adaptShrubRecipeToPlantGraph,
  adaptTreeRecipeToPlantGraph,
} from '../src/generators/vegetation/plant-graph-adapters';
import { generateShrubAsset } from '../src/generators/vegetation/shrub-asset';
import {
  createNaturePropRecipe,
  type NaturePropVariant,
} from '../src/model/assets/nature-prop';
import { createShrubRecipe } from '../src/model/assets/shrub';
import { createTreeRecipe, type TreeRecipe } from '../src/model/assets/tree';

function extractZipFilenames(zipBytes: Uint8Array): string[] {
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  const decoder = new TextDecoder();
  const names: string[] = [];
  let cursor = 0;

  while (cursor + 30 <= zipBytes.length) {
    const signature = view.getUint32(cursor, true);
    if (signature !== 0x04034b50) break;
    const dataLength = view.getUint32(cursor + 18, true);
    const nameLength = view.getUint16(cursor + 26, true);
    const extraLength = view.getUint16(cursor + 28, true);
    const nameStart = cursor + 30;
    names.push(decoder.decode(zipBytes.subarray(nameStart, nameStart + nameLength)));
    cursor = nameStart + nameLength + extraLength + dataLength;
  }

  return names;
}

test('FG-018: adaptNaturePropToPlantGraph emits valid grounded graphs across all 6 prop categories and ignores color edits', () => {
  const sampleVariants: readonly NaturePropVariant[] = [
    'sunflower',
    'papyrus',
    'victoria-regia',
    'broccoli',
    'pomegranate',
    'parsley',
  ];

  for (const variant of sampleVariants) {
    const recipe = createNaturePropRecipe(variant, `PG-PROP-${variant}`);
    const graph = adaptNaturePropToPlantGraph(recipe);
    const validation = validatePlantGraph(graph);
    assert.equal(validation.valid, true, `${variant} graph invalid: ${validation.errors.join('; ')}`);

    const summary = summarizePlantGraph(graph);
    assert.ok(summary.axisCount >= 1, `${variant} must have >= 1 axis`);
    assert.ok(summary.organCount >= 1, `${variant} must have >= 1 organ`);
    assert.ok(summary.bounds.dimensions[1] > 0.05, `${variant} must have positive height`);

    // Appearance-only color edits must preserve exact structural PlantGraph output
    const recolored = adaptNaturePropToPlantGraph({
      ...recipe,
      parameters: {
        ...recipe.parameters,
        primaryColor: '#ff00aa',
        secondaryColor: '#00aaff',
        accentColor: '#ffee00',
      },
    });
    assert.deepEqual(recolored, graph, `${variant} PlantGraph must be invariant to color edits`);
  }
});

test('FG-018/FG-024/FG-062: planOrganBatchesForLod reduces organs monotonically with silhouette compensation and strong draw-call savings', () => {
  const shrubGraph = adaptShrubRecipeToPlantGraph(createShrubRecipe('azalea', 'LOD-AZALEA-01'));
  const lod0 = planOrganBatchesForLod(shrubGraph, 0);
  const lod1 = planOrganBatchesForLod(shrubGraph, 1);
  const lod2 = planOrganBatchesForLod(shrubGraph, 2);

  assert.equal(lod0.totalKeptOrgans, lod0.totalSourceOrgans);
  assert.ok(
    lod0.totalKeptOrgans > lod1.totalKeptOrgans && lod1.totalKeptOrgans > lod2.totalKeptOrgans,
    `Expected strict LOD organ reduction: ${lod0.totalKeptOrgans} > ${lod1.totalKeptOrgans} > ${lod2.totalKeptOrgans}`,
  );
  assert.ok(lod0.drawCallReductionRatio > 0.75, `Expected >75% draw-call reduction, got ${lod0.drawCallReductionRatio}`);

  const leaf0 = lod0.batches.find(batch => batch.kind === 'leaf')!;
  const leaf1 = lod1.batches.find(batch => batch.kind === 'leaf')!;
  const leaf2 = lod2.batches.find(batch => batch.kind === 'leaf')!;
  assert.equal(leaf0.mode, 'instanced');
  assert.ok(leaf0.scaleCompensation < leaf1.scaleCompensation && leaf1.scaleCompensation < leaf2.scaleCompensation);

  // Forced merged mode collapses every organ kind into a static merged batch
  const mergedPlan = planOrganBatchesForLod(shrubGraph, 0, { forceMerged: true });
  assert.ok(mergedPlan.batches.every(batch => batch.mode === 'merged'));
});

test('FG-062: buildInstancedOrgansFromGraph materializes finite GPU InstancedMesh and merged static meshes across LOD 0-2', () => {
  const baseIpe = createTreeRecipe('oak', 'INST-IPE-01');
  const ipeRecipe: TreeRecipe = {
    ...baseIpe,
    parameters: {
      ...baseIpe.parameters,
      ornamental: 'ipe-yellow',
      bloomStage: 'bloom',
    },
  };
  const treeGraph = adaptTreeRecipeToPlantGraph(ipeRecipe);
  const lod0 = buildInstancedOrgansFromGraph(treeGraph, 0);
  const lod1 = buildInstancedOrgansFromGraph(treeGraph, 1);
  const lod2 = buildInstancedOrgansFromGraph(treeGraph, 2);
  const merged = buildInstancedOrgansFromGraph(treeGraph, 0, { forceMerged: true });

  try {
    assert.ok(lod0.drawCalls >= 1 && lod0.drawCalls <= 6);
    assert.ok(lod0.instancedMeshCount >= 1, 'Expected GPU InstancedMesh for flowering Ipê canopy');
    assert.ok(
      lod0.triangles > lod1.triangles && lod1.triangles > lod2.triangles,
      `Expected monotonic LOD triangle reduction: ${lod0.triangles} > ${lod1.triangles} > ${lod2.triangles}`,
    );

    assert.equal(merged.instancedMeshCount, 0);
    assert.equal(merged.mergedMeshCount, merged.plan.batches.length);
    assert.equal(merged.triangles, lod0.triangles);

    merged.group.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      const pos = node.geometry.getAttribute('position') as THREE.BufferAttribute;
      assert.ok(pos.count > 0);
      for (let i = 0; i < pos.array.length; i++) {
        assert.ok(Number.isFinite(pos.array[i]!), 'Merged organ vertex must be finite');
      }
    });
  } finally {
    lod0.dispose();
    lod1.dispose();
    lod2.dispose();
    merged.dispose();
  }
});

test('FG-067 & FG-068: OBJ+MTL serialization, Asset Manifest generation, and ZIP bundle integrity', () => {
  const recipe = createNaturePropRecipe('pomegranate', 'EXPORT-POM-01');
  const asset = createNaturePropAsset(recipe);
  const plantGraph = summarizePlantGraph(adaptNaturePropToPlantGraph(recipe));

  try {
    const manifest = buildAssetManifest(asset.group, {
      assetId: 'fruits-pomegranate',
      category: recipe.category,
      speciesId: recipe.parameters.variant,
      seed: recipe.seed,
      style: recipe.style,
      lod: recipe.lod,
      baseFilename: 'flora-gen-pomegranate',
      formatExtension: 'obj',
      plantGraph,
    });

    assert.equal(manifest.schema, 'flora-gen-manifest');
    assert.equal(manifest.schemaVersion, 1);
    assert.equal(manifest.units, 'meters');
    assert.equal(manifest.upAxis, 'Y');
    assert.ok(Math.abs(manifest.bounds.groundOffsetY) < 0.02, `Expected grounded minY, got ${manifest.bounds.groundOffsetY}`);
    assert.ok(manifest.bounds.dimensions[1] > 0.5);
    assert.ok(manifest.collision.stemCylinder.radius > 0 && manifest.collision.canopySphere.radius > 0);
    assert.equal(manifest.lodFiles.length, 3);
    assert.ok(manifest.geometry.triangles > 1000);
    assert.ok(manifest.plantGraph && manifest.plantGraph.organCount > 0);

    // JSON round-trip check
    const reparsed = JSON.parse(serializeAssetManifest(manifest)) as typeof manifest;
    assert.deepEqual(reparsed, manifest);

    // Paired OBJ + MTL verification
    const serialized = serializeAssetObjectWithMaterials(asset.group, 'flora-gen-pomegranate');
    assert.equal(serialized.mtlFilename, 'flora-gen-pomegranate.mtl');
    assert.ok(serialized.obj.includes('mtllib flora-gen-pomegranate.mtl'));
    assert.ok(serialized.obj.includes('usemtl '));
    assert.ok(serialized.materialNames.length >= 2);
    for (const matName of serialized.materialNames) {
      assert.ok(serialized.mtl.includes(`newmtl ${matName}`), `Missing newmtl ${matName} in MTL`);
    }
    assert.ok(serialized.mtl.includes('Pr ') && serialized.mtl.includes('Pm '));

    // Deterministic ZIP bundle verification
    const zipA = buildObjMtlBundleZip(asset.group, 'flora-gen-pomegranate', { manifest });
    const zipB = buildObjMtlBundleZip(asset.group, 'flora-gen-pomegranate', { manifest });
    assert.deepEqual(zipA, zipB, 'OBJ+MTL+Manifest ZIP must be byte-for-byte deterministic');
    assert.deepEqual(extractZipFilenames(zipA), [
      'flora-gen-pomegranate.obj',
      'flora-gen-pomegranate.mtl',
      'flora-gen-pomegranate.manifest.json',
    ]);
  } finally {
    asset.dispose();
  }
});

test('FG-057: multi-scenario benchmark runner evaluates p50/p95/triangle budgets and formats Markdown', () => {
  const oakRecipe = createTreeRecipe('oak', 'BENCH-TEST-OAK');
  const azaleaRecipe = createShrubRecipe('azalea', 'BENCH-TEST-AZALEA');
  const pomRecipe = createNaturePropRecipe('pomegranate', 'BENCH-TEST-POM');

  const report = runMultiScenarioBenchmark([
    {
      id: 'oak',
      label: 'Carvalho V10',
      iterations: 2,
      budgetP95Ms: 2500,
      maxTriangles: 100_000,
      run() {
        const asset = generateDeciduousTree(oakRecipe);
        const metrics = { triangles: asset.triangles, drawCalls: asset.group.children.length };
        asset.dispose();
        return metrics;
      },
    },
    {
      id: 'azalea',
      label: 'Azaleia V3',
      iterations: 2,
      budgetP95Ms: 1500,
      maxTriangles: 80_000,
      run() {
        const asset = generateShrubAsset(azaleaRecipe);
        const metrics = { triangles: asset.triangles, drawCalls: asset.group.children.length };
        asset.dispose();
        return metrics;
      },
    },
    {
      id: 'pomegranate',
      label: 'Romãzeira',
      iterations: 2,
      budgetP95Ms: 1000,
      maxTriangles: 75_000,
      run() {
        const asset = createNaturePropAsset(pomRecipe);
        const metrics = { triangles: asset.triangles, drawCalls: asset.group.children.length };
        asset.dispose();
        return metrics;
      },
    },
  ]);

  assert.equal(report.passed, true, `Benchmark failed: ${formatBenchmarkMarkdown(report)}`);
  assert.equal(report.totalScenarios, 3);
  assert.equal(report.passedScenarios, 3);
  assert.ok(report.csv.includes('scenario,stage,samples,min_ms,mean_ms,p50_ms,p95_ms,max_ms'));

  const markdown = formatBenchmarkMarkdown(report);
  assert.ok(markdown.includes('Status: **PASS**'));
  assert.ok(markdown.includes('Carvalho V10'));

  // Budget enforcement check: impossibly low triangle cap must fail cleanly
  const failing = runMultiScenarioBenchmark([
    {
      id: 'tiny-cap',
      label: 'Tiny Cap',
      iterations: 1,
      budgetP95Ms: 5000,
      maxTriangles: 10,
      run: () => ({ triangles: 500, drawCalls: 1 }),
    },
  ]);
  assert.equal(failing.passed, false);
  assert.equal(failing.scenarios[0]!.withinTriangleBudget, false);
});
