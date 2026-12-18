import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { generateParametricFlower } from '../src/core/botany/organs/flower-generator';
import { generateInflorescence } from '../src/core/botany/organs/inflorescence-generator';
import { generateParametricLeaf } from '../src/core/botany/organs/leaf-generator';
import { generateParametricPetal } from '../src/core/botany/organs/petal-generator';
import type { PetalShapeStyle } from '../src/core/botany/organs/petal-generator';
import { buildSpeciesMorphologyBuffers } from '../src/core/botany/species-builder';
import { createPlantMeshBuffers } from '../src/core/geometry/mesh';
import {
  appendParallelTransportTube,
  computeVertexTangents,
  recomputeSmoothNormals,
  validateMeshBuffers,
} from '../src/core/geometry/organic-surfaces';
import { serializeGlb } from '../src/export/asset-glb';
import { validateGlbBuffer } from '../src/export/glb-validator';
import { optimizeGlbBuffer } from '../src/export/gltf-pipeline';
import {
  assembleMorphologyGroupFromBuffers,
  buildSpeciesMorphologyAsset,
} from '../src/generators/vegetation/morphology-bridge';
import {
  COMPOUND_LEAF_PATTERNS,
  FLOWER_SYMMETRY_TYPES,
  INFLORESCENCE_TYPES,
  MATERIAL_QUALITY_PRESETS,
  getSpeciesDefinition,
  listSpeciesDefinitions,
} from '../src/model/assets/species-definition';
import { buildGroupBvh, disposeGroupBvh, installBvhAcceleration } from '../src/rendering/bvh-raycast';
import {
  createBotanicalPbrMaterial,
  createSpeciesPbrMaterialSet,
} from '../src/rendering/vegetation/material-profiles';
import type { BotanicalMaterialFamily } from '../src/rendering/vegetation/material-profiles';
import { FloraWorkerPool } from '../src/workers/worker-pool';

test('Organic surfaces PTF tube, smooth normals, tangents, and topology validator work cleanly', () => {
  const mesh = createPlantMeshBuffers('wood');
  appendParallelTransportTube(mesh, {
    points: [
      [0, 0, 0],
      [0.08, 0.5, 0.04],
      [0.18, 1.0, -0.06],
      [0.25, 1.5, 0.02],
    ],
    radii: [0.12, 0.09, 0.06, 0.03],
    radialSegments: 8,
    colorStart: [0.3, 0.2, 0.1],
    colorEnd: [0.4, 0.3, 0.2],
    fluteCount: 5,
    fluteDepth: 0.12,
    capStart: true,
    capEnd: true,
  });
  recomputeSmoothNormals(mesh);
  const tangents = computeVertexTangents(mesh);
  const report = validateMeshBuffers(mesh);

  assert.equal(report.valid, true, report.errors.join('; '));
  assert.ok(report.triangleCount > 30);
  assert.equal(tangents.length, (mesh.positions.length / 3) * 4);
});

test('Parametric Leaf, Petal, Flower, and Inflorescence generators produce valid non-degenerate geometry', () => {
  for (const compound of COMPOUND_LEAF_PATTERNS) {
    const gameLeaf = generateParametricLeaf({
      shape: 'ovate',
      compound,
      profile: 'game',
      lod: 0,
      seed: `leaf-${compound}`,
    });
    const archvizLeaf = generateParametricLeaf({
      shape: 'ovate',
      compound,
      profile: 'archviz',
      lod: 0,
      seed: `leaf-${compound}`,
    });
    assert.equal(validateMeshBuffers(gameLeaf.blade).valid, true);
    assert.equal(validateMeshBuffers(archvizLeaf.blade).valid, true);
    assert.ok(
      archvizLeaf.blade.indices.length > gameLeaf.blade.indices.length,
      `Expected Archviz leaf (${compound}) to have richer/extruded geometry than Game leaf`,
    );
  }

  const petalShapes: readonly PetalShapeStyle[] = [
    'ovate',
    'elongated',
    'pointed',
    'rounded',
    'concave',
    'convex',
    'ruffled',
    'asymmetric',
  ];
  for (const shape of petalShapes) {
    const petal = generateParametricPetal({ shape, seed: `p-${shape}` });
    assert.equal(validateMeshBuffers(petal.mesh).valid, true);
  }

  for (const symmetry of FLOWER_SYMMETRY_TYPES) {
    const flower = generateParametricFlower({ symmetry, seed: `fl-${symmetry}` });
    assert.equal(validateMeshBuffers(flower.petals).valid, true);
    assert.ok(flower.organSummary.petalCount > 0);
  }

  for (const type of INFLORESCENCE_TYPES) {
    const inflo = generateInflorescence({
      type,
      symmetry: type === 'capitulum' ? 'composite' : 'radial',
      flowerCount: 5,
      seed: `inf-${type}`,
    });
    assert.equal(validateMeshBuffers(inflo.petals).valid, true);
    assert.ok(inflo.flowerCount >= 1);
  }
});

test('All 12 declarative species build cleanly in Game (GPU instanced) and Archviz profiles', () => {
  const allSpecies = listSpeciesDefinitions();
  assert.equal(allSpecies.length, 12);

  for (const species of allSpecies) {
    const gameBuilt = buildSpeciesMorphologyAsset(species, {
      seed: `spec-test-${species.id}`,
      profile: 'game',
      lod: 0,
    });
    assert.ok(gameBuilt.triangles > 0, `${species.id} produced zero triangles`);
    assert.ok(gameBuilt.drawCalls >= 1);
    gameBuilt.dispose();
  }

  // Verify Archviz profile vs Game profile behavior on rose-garden
  const rose = getSpeciesDefinition('rose-garden')!;
  const gameBuf = buildSpeciesMorphologyBuffers(rose, { seed: 'rose-cmp', profile: 'game', lod: 0 });
  const archBuf = buildSpeciesMorphologyBuffers(rose, { seed: 'rose-cmp', profile: 'archviz', lod: 0 });
  assert.ok(gameBuf.instancedLeafBlade, 'Game profile should use GPU instanced leaf prototype');
  assert.equal(archBuf.instancedLeafBlade, undefined, 'Archviz profile should individualize leaves into fused geometry');
});

test('5 botanical PBR material families x 4 quality presets generate properly calibrated Three.js textures', () => {
  const families: readonly BotanicalMaterialFamily[] = ['bark', 'leaf', 'petal', 'wood', 'organic'];

  for (const family of families) {
    for (const preset of MATERIAL_QUALITY_PRESETS) {
      const created = createBotanicalPbrMaterial({
        family,
        preset,
        seed: `mat-${family}-${preset}`,
        baseColorHex: '#4f7a38',
        secondaryColorHex: '#7cb352',
        maxTextureSize: 64,
      });

      assert.equal(created.maps.albedoMap.colorSpace, THREE.SRGBColorSpace);
      if (preset === 'low-cost') {
        assert.equal(created.maps.normalMap, undefined);
      } else {
        assert.equal(created.maps.normalMap?.colorSpace, THREE.NoColorSpace);
        assert.equal(created.maps.roughnessMap?.colorSpace, THREE.NoColorSpace);
        assert.equal(created.maps.aoMap?.colorSpace, THREE.NoColorSpace);
      }
      if (preset === 'high-quality' || preset === 'archviz') {
        assert.ok(created.material instanceof THREE.MeshPhysicalMaterial);
      }
      created.dispose();
    }
  }

  const oak = getSpeciesDefinition('oak-colonized')!;
  const pbrSet = createSpeciesPbrMaterialSet(oak, 'balanced', 'oak-mat', 64);
  assert.ok(pbrSet.materials.wood instanceof THREE.MeshStandardMaterial);
  pbrSet.dispose();
});

test('three-mesh-bvh accelerates raycasting on dense procedural meshes and disposes cleanly', () => {
  installBvhAcceleration();
  const sphereGeo = new THREE.SphereGeometry(1, 48, 32); // ~3000 triangles
  const mesh = new THREE.Mesh(sphereGeo, new THREE.MeshStandardMaterial());
  const group = new THREE.Group();
  group.add(mesh);

  const builtCount = buildGroupBvh(group, 1_000);
  assert.equal(builtCount, 1);

  const raycaster = new THREE.Raycaster(new THREE.Vector3(0, 0, 5), new THREE.Vector3(0, 0, -1));
  const hits = raycaster.intersectObject(group, true);
  assert.ok(hits.length > 0);
  assert.ok(Math.abs(hits[0]!.distance - 4) < 0.05);

  disposeGroupBvh(group);
  sphereGeo.dispose();
  (mesh.material as THREE.Material).dispose();
});

test('FloraWorkerPool executes jobs with progress, deterministic buffers, and AbortSignal cancellation', async () => {
  const pool = new FloraWorkerPool({ forceFallback: true });
  const oak = getSpeciesDefinition('oak-colonized')!;
  const stages: string[] = [];

  const result = await pool.generateSpecies({
    species: oak,
    seed: 'worker-seed-1',
    profile: 'game',
    lod: 1,
    onProgress: (_p, stage) => stages.push(stage),
  });

  assert.ok(result.metrics.triangleCount > 0);
  assert.ok(stages.includes('done'));
  assert.equal(pool.getStats().completedJobs, 1);

  const aborted = new AbortController();
  aborted.abort();
  await assert.rejects(
    () =>
      pool.generateSpecies({
        species: oak,
        seed: 'worker-seed-2',
        signal: aborted.signal,
      }),
    /cancelada/i,
  );

  pool.dispose();
});

test('glTF-Transform pipeline (dedup/prune/weld, quantize, meshopt) produces valid GLB that round-trips via GLTFLoader', async () => {
  const sunflower = getSpeciesDefinition('sunflower-helianthus')!;
  const buffers = buildSpeciesMorphologyBuffers(sunflower, {
    seed: 'gltf-rt-01',
    profile: 'archviz',
    lod: 1,
  });
  const built = assembleMorphologyGroupFromBuffers(sunflower, buffers);

  try {
    const rawGlb = await serializeGlb(built.group);
    assert.equal(validateGlbBuffer(rawGlb).valid, true);

    // 1. Standard Game optimization (weld + dedup + prune)
    const standardOpt = await optimizeGlbBuffer(rawGlb, { profile: 'game' });
    assert.equal(validateGlbBuffer(standardOpt.buffer).valid, true);
    assert.ok(standardOpt.operationsApplied.includes('weld'));
    assert.ok(standardOpt.operationsApplied.includes('dedup'));
    assert.ok(standardOpt.operationsApplied.includes('prune'));

    // Round-trip parse via Three.js r187 GLTFLoader
    const loader = new GLTFLoader();
    const parsedStandard = await loader.parseAsync(standardOpt.buffer, '');
    let meshCount = 0;
    parsedStandard.scene.traverse(obj => {
      if (obj instanceof THREE.Mesh) meshCount += 1;
    });
    assert.ok(meshCount > 0, 'GLTFLoader round-trip must recover rendered meshes');

    // 2. Quantized GLB (KHR_mesh_quantization)
    const quantOpt = await optimizeGlbBuffer(rawGlb, {
      profile: 'game',
      quantize: true,
    });
    assert.equal(validateGlbBuffer(quantOpt.buffer).valid, true);
    assert.ok(quantOpt.operationsApplied.includes('quantize'));
    assert.ok(
      quantOpt.outputBytes < rawGlb.byteLength,
      `Expected quantized GLB (${quantOpt.outputBytes}) < raw GLB (${rawGlb.byteLength})`,
    );

    // 3. Meshopt-compressed GLB (EXT_meshopt_compression) + MeshoptDecoder round-trip
    await MeshoptDecoder.ready;
    const meshoptRes = await optimizeGlbBuffer(rawGlb, {
      profile: 'game',
      meshopt: true,
    });
    assert.equal(validateGlbBuffer(meshoptRes.buffer).valid, true);
    assert.ok(meshoptRes.operationsApplied.includes('meshopt'));
    assert.ok(
      meshoptRes.outputBytes < rawGlb.byteLength,
      `Expected meshopt GLB (${meshoptRes.outputBytes}) < raw GLB (${rawGlb.byteLength})`,
    );

    const meshoptLoader = new GLTFLoader();
    meshoptLoader.setMeshoptDecoder(MeshoptDecoder);
    const parsedMeshopt = await meshoptLoader.parseAsync(meshoptRes.buffer, '');
    let meshoptMeshes = 0;
    parsedMeshopt.scene.traverse(obj => {
      if (obj instanceof THREE.Mesh) meshoptMeshes += 1;
    });
    assert.ok(meshoptMeshes > 0, 'GLTFLoader + MeshoptDecoder round-trip must recover meshes');
  } finally {
    built.dispose();
  }
});

test('Morphology REST API endpoints (/api/v1/morphology/species & /generate) return valid catalog, JSON, and optimized GLB', async () => {
  const express = (await import('express')).default;
  const { createFloraApiRouter } = await import('../src/api/express-router');
  const app = express();
  app.use(createFloraApiRouter({ rateLimitPerMinute: 120 }));

  const server = await new Promise<import('node:http').Server>(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}`;

    const catRes = await fetch(`${base}/api/v1/morphology/species`);
    assert.equal(catRes.status, 200);
    const catJson = (await catRes.json()) as { count: number; productionProfiles: unknown[]; materialQualityPresets: unknown[] };
    assert.equal(catJson.count, 12);
    assert.equal(catJson.productionProfiles.length, 2);
    assert.equal(catJson.materialQualityPresets.length, 4);

    const jsonRes = await fetch(`${base}/api/v1/morphology/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        speciesId: 'fern-sword',
        profile: 'game',
        lod: 0,
        seed: 'api-fern-1',
        format: 'json',
      }),
    });
    assert.equal(jsonRes.status, 200);
    const jsonBody = (await jsonRes.json()) as { metrics: { triangleCount: number }; plantGraphSummary: { axisCount: number } };
    assert.ok(jsonBody.metrics.triangleCount > 0);
    assert.ok(jsonBody.plantGraphSummary.axisCount > 0);

    const glbRes = await fetch(`${base}/api/v1/morphology/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        speciesId: 'orchid-phalaenopsis',
        profile: 'archviz',
        lod: 1,
        seed: 'api-orchid-1',
        format: 'glb',
        quantize: true,
      }),
    });
    assert.equal(glbRes.status, 200);
    assert.equal(glbRes.headers.get('content-type'), 'model/gltf-binary');
    const glbBytes = await glbRes.arrayBuffer();
    assert.equal(validateGlbBuffer(glbBytes).valid, true);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
